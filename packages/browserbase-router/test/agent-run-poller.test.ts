import { describe, expect, test } from "bun:test";
import { AgentRunPoller } from "../src/infrastructure/browserbase/agent-run-poller.ts";

describe("AgentRunPoller", () => {
	test("includes the remote run ID when local polling times out", async () => {
		const poller = new AgentRunPoller({} as never, async () => {}, 1, 0);
		try {
			await poller.wait("run-timeout", { status: "PENDING" } as never);
			expect.unreachable("expected timeout");
		} catch (error) {
			expect(error).toMatchObject({
				code: "ROUTER_TIMEOUT",
				runId: "run-timeout",
			});
		}
	});

	test("does not poll a terminal initial run", async () => {
		let retrievals = 0;
		const client = {
			agents: {
				runs: {
					listMessages: async () => ({ data: [], nextSince: null }),
					retrieve: async () => {
						retrievals += 1;
					},
				},
			},
		};
		const poller = new AgentRunPoller(client as never, async () => {}, 0, 100);
		const { run } = await poller.wait("run-complete", {
			status: "COMPLETED",
		} as never);
		expect(run.status).toBe("COMPLETED");
		expect(retrievals).toBe(0);
	});

	test("continues polling when progress messages cannot be read", async () => {
		let retrievals = 0;
		const client = {
			agents: {
				runs: {
					listMessages: async () => {
						throw new SyntaxError("Unexpected string");
					},
					retrieve: async () => {
						retrievals += 1;
						return { status: "COMPLETED" };
					},
				},
			},
		};
		const poller = new AgentRunPoller(client as never, async () => {}, 0, 100);
		const { run, messages } = await poller.wait("run-progress-error", {
			status: "PENDING",
		} as never);
		expect(run.status).toBe("COMPLETED");
		expect(messages).toEqual([]);
		expect(retrievals).toBe(1);
	});

	test("aborts a hung SDK request at the polling deadline", async () => {
		const client = {
			agents: {
				runs: {
					listMessages: async (
						_runId: string,
						_query: unknown,
						options: { signal: AbortSignal },
					) =>
						new Promise((_, reject) => {
							options.signal.addEventListener(
								"abort",
								() => reject(options.signal.reason),
								{
									once: true,
								},
							);
						}),
				},
			},
		};
		const poller = new AgentRunPoller(client as never, async () => {}, 1, 10);
		await expect(
			poller.wait("run-hung", { status: "PENDING" } as never),
		).rejects.toMatchObject({ code: "ROUTER_TIMEOUT", runId: "run-hung" });
	});

	test("preserves a caller abort instead of converting it to a timeout", async () => {
		const controller = new AbortController();
		const reason = new Error("caller stopped");
		const client = {
			agents: {
				runs: {
					listMessages: async (
						_runId: string,
						_query: unknown,
						options: { signal: AbortSignal },
					) =>
						new Promise((_, reject) => {
							options.signal.addEventListener(
								"abort",
								() => reject(options.signal.reason),
								{
									once: true,
								},
							);
						}),
				},
			},
		};
		const poller = new AgentRunPoller(
			client as never,
			async () => {},
			1,
			1_000,
		);
		const waiting = poller.wait(
			"run-abort",
			{ status: "PENDING" } as never,
			controller.signal,
		);
		controller.abort(reason);
		await expect(waiting).rejects.toBe(reason);
	});

	test("preserves a caller abort while waiting between polling attempts", async () => {
		const controller = new AbortController();
		const reason = new Error("caller stopped during delay");
		const client = {
			agents: {
				runs: {
					listMessages: async () => ({ data: [], nextSince: null }),
					retrieve: async () => ({ status: "COMPLETED" }),
				},
			},
		};
		const poller = new AgentRunPoller(
			client as never,
			async () => {},
			1_000,
			2_000,
		);
		const waiting = poller.wait(
			"run-delay-abort",
			{ status: "PENDING" } as never,
			controller.signal,
		);
		await Promise.resolve();
		controller.abort(reason);
		await expect(waiting).rejects.toBe(reason);
	});
});
