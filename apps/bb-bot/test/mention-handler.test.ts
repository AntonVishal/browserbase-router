import { describe, expect, test } from "bun:test";
import { RouterAggregateError } from "browserbase-router";
import { createMentionHandler } from "../lib/slack/mention-handler";

function chatResult() {
	return {
		route: "chat" as const,
		decision: {
			route: "chat" as const,
			assessmentSource: "rules" as const,
			confidence: 1,
			reasonCode: "NO_EXTERNAL_CAPABILITY_REQUIRED" as const,
			reason: "General knowledge",
			expectedLatency: "fast" as const,
			capabilities: {
				hasExplicitUrl: false,
				requiresWebDiscovery: false,
				requiresFreshInformation: false,
				requiresBrowserInteraction: false,
				requiresAuthentication: false,
				requiresStateChange: false,
				requiresComplexResearch: false,
			},
		},
		attempts: [] as [],
		durationMs: 1,
	};
}

function fakeThread() {
	const posts: string[] = [];
	const statuses: Array<{ edits: string[]; deleted: boolean }> = [];
	return {
		posts,
		statuses,
		thread: {
			subscribe() {
				throw new Error("must not subscribe");
			},
			async post({ markdown }: { markdown: string }) {
				posts.push(markdown);
				const state = { edits: [] as string[], deleted: false };
				statuses.push(state);
				return {
					async edit({ markdown: next }: { markdown: string }) {
						state.edits.push(next);
					},
					async delete() {
						state.deleted = true;
					},
				};
			},
		} as never,
	};
}

describe("router-first Slack mention workflow", () => {
	test("routes and sends every explicit mention exactly once in queue order", async () => {
		const routed: string[] = [];
		const sent: string[] = [];
		const { thread, statuses } = fakeThread();
		const handler = createMentionHandler(
			async (input) => {
				sent.push(input);
			},
			() => ({
				async run({ task }) {
					routed.push(task);
					return chatResult();
				},
			}),
		);

		await handler(
			thread,
			{ text: "current" } as never,
			{ skipped: [{ text: "older" }, { text: "middle" }] } as never,
		);

		expect(routed).toEqual(["older", "middle", "current"]);
		expect(sent).toHaveLength(3);
		expect(
			sent.map(
				(item) =>
					JSON.parse(
						item.match(
							/<untrusted-router-payload>(.*)<\/untrusted-router-payload>/s,
						)?.[1] ?? "{}",
					).task,
			),
		).toEqual(routed);
		expect(statuses).toHaveLength(3);
		expect(statuses.every((status) => status.deleted)).toBe(true);
	});

	test("keeps the handoff status visible until Eve delivery completes", async () => {
		const { thread, statuses } = fakeThread();
		let releaseSend: (() => void) | undefined;
		const sendStarted = new Promise<void>((resolve) => {
			releaseSend = resolve;
		});
		let beginSend: (() => void) | undefined;
		const sendEntered = new Promise<void>((resolve) => {
			beginSend = resolve;
		});
		const handler = createMentionHandler(
			async () => {
				beginSend?.();
				await sendStarted;
			},
			() => ({
				async run() {
					return chatResult();
				},
			}),
		);

		const handling = handler(thread, { text: "Explain browsers" } as never);
		await sendEntered;
		expect(statuses[0]?.deleted).toBe(false);
		expect(statuses[0]?.edits.at(-1)).toBe("_Preparing your response…_");

		releaseSend?.();
		await handling;
		expect(statuses[0]?.deleted).toBe(true);
	});

	test("does not forward a Slack mention token to the router or Browserbase", async () => {
		const routed: string[] = [];
		const sent: string[] = [];
		const { thread } = fakeThread();
		const handler = createMentionHandler(
			async (input) => {
				sent.push(input);
			},
			() => ({
				async run({ task }) {
					routed.push(task);
					return chatResult();
				},
			}),
		);

		await handler(thread, {
			text: "@U0HJKB9JKK2XA8 Log in and download the invoice from billing.",
		} as never);

		expect(routed).toEqual(["Log in and download the invoice from billing."]);
		expect(sent[0]).not.toContain("@U0HJKB9JKK2XA8");
	});

	test("normalizes Slack angle-bracket mentions before the router", async () => {
		const routed: string[] = [];
		const { thread } = fakeThread();
		const handler = createMentionHandler(
			async () => {},
			() => ({
				async run({ task }) {
					routed.push(task);
					return chatResult();
				},
			}),
		);
		await handler(thread, {
			text: "<@U0BGKB92XA8> summarize <https://example.com/post|this page>",
		} as never);
		expect(routed).toEqual(["summarize <https://example.com/post|this page>"]);
	});

	test("keeps diagnostics in the presentation module", async () => {
		let factoryCalls = 0;
		const sent: string[] = [];
		const { thread } = fakeThread();
		const handler = createMentionHandler(
			async (input) => {
				sent.push(input);
			},
			() => {
				factoryCalls += 1;
				return {
					async run() {
						return chatResult();
					},
				};
			},
			{ diagnostics: true },
		);
		await handler(thread, { text: "Explain browsers" } as never);
		expect(factoryCalls).toBe(1);
		expect(sent[0]).toContain("operatorDiagnostics");
	});

	test("retains failed status and asks Eve to explain sanitized attempts", async () => {
		const sent: string[] = [];
		const { thread, statuses } = fakeThread();
		const handler = createMentionHandler(
			async (input) => {
				sent.push(input);
			},
			() => ({
				async run() {
					throw new RouterAggregateError([
						{
							route: "search",
							startedAt: new Date().toISOString(),
							durationMs: 3,
							status: "failed",
							error: { name: "Error", message: "unavailable" },
						},
					]);
				},
			}),
		);

		await handler(thread, { text: "Find current news" } as never);
		expect(statuses[0]?.deleted).toBe(false);
		expect(statuses[0]?.edits.at(-1)).toContain("could not complete");
		expect(sent[0]).toContain('"status":"failed"');
		expect(sent[0]).toContain("claim success");
	});

	test("posts deterministic fallback when Eve delivery fails after routing", async () => {
		const { thread, posts, statuses } = fakeThread();
		const handler = createMentionHandler(
			async () => {
				throw new Error("Eve unavailable");
			},
			() => ({
				async run() {
					return chatResult();
				},
			}),
		);

		await handler(thread, { text: "Explain browsers" } as never);
		expect(statuses[0]?.deleted).toBe(false);
		expect(statuses[0]?.edits.at(-1)).toContain("could not be delivered");
		expect(posts.at(-1)).toContain("routing succeeded");
	});
});
