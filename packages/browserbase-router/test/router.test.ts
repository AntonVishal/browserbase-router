import { describe, expect, test } from "bun:test";
import type { LanguageModel } from "ai";
import { createBrowserbaseRouter, RouterAggregateError } from "../src/index.ts";
import { createBrowserbaseFake } from "./support/browserbase.test.ts";

const model = "test/unused" as LanguageModel;

function client(overrides: Record<string, unknown> = {}) {
	return {
		search: {
			web: async () => ({
				query: "q",
				requestId: "search-1",
				results: [
					{ id: "1", title: "Browserbase", url: "https://browserbase.com" },
				],
			}),
		},
		fetchAPI: {
			create: async () => ({
				id: "fetch-1",
				content: "hello",
				contentType: "text/markdown",
				encoding: "utf-8",
				headers: {},
				statusCode: 200,
			}),
		},
		agents: {
			runs: {
				create: async () => ({
					runId: "run-1",
					status: "PENDING",
					task: "task",
					createdAt: "",
					updatedAt: "",
				}),
				listMessages: async () => ({ data: [], nextSince: null }),
				retrieve: async () => ({
					runId: "run-1",
					status: "COMPLETED",
					task: "task",
					createdAt: "",
					updatedAt: "",
					result: { answer: "done", source: "https://example.com" },
					sessionId: "session-1",
				}),
			},
		},
		...overrides,
	};
}

function router(
	clientArg: ReturnType<typeof client> = client(),
	options: {
		polling?: { intervalMs?: number };
		agents?: {
			agentId: string;
			name: string;
			description: string;
			resultSchema?: Record<string, unknown>;
		}[];
	} = {},
) {
	return createBrowserbaseRouter({
		client: clientArg as never,
		model,
		...options,
	});
}

describe("day-to-day Slack demos", () => {
	test("Find latest Browserbase Agents posts → Search", async () => {
		const decision = await router().classify({
			task: "Find latest Browserbase Agents posts",
		});
		expect(decision.route).toBe("search");
		expect(decision.confidence).toBe(0.85);
		expect(decision.capabilities.requiresWebDiscovery).toBe(true);
	});

	test("Summarize a known URL → Fetch", async () => {
		const decision = await router().classify({
			task: "Summarize https://www.browserbase.com/blog/introducing-browserbase-agents",
		});
		expect(decision.route).toBe("fetch");
	});

	test("What's on this page with a URL → Fetch", async () => {
		const decision = await router().classify({
			task: "What's on this page? https://example.com/docs",
		});
		expect(decision.route).toBe("fetch");
	});

	test("Log in and download the invoice → Agent", async () => {
		const decision = await router().classify({
			task: "Log in and download the invoice",
		});
		expect(decision.route).toBe("agent");
	});
});

describe("routing", () => {
	test("uses the typed Browserbase fake to assert adapter request shape", async () => {
		const fake = createBrowserbaseFake();
		const result = await createBrowserbaseRouter({
			client: fake.client,
			model,
		}).run({ task: "Find Browserbase news" });
		expect(result.route).toBe("search");
		expect(fake.requests.search).toEqual([
			{ query: "Find Browserbase news", numResults: 10 },
		]);
	});

	test.each(["", "   "])("rejects an empty task", async (task) => {
		await expect(router().run({ task })).rejects.toBeInstanceOf(TypeError);
	});

	test.each([
		"not a URL",
		"file:///etc/passwd",
		"ftp://example.com/file",
	])("rejects invalid explicit URL %s", async (url) => {
		await expect(router().run({ task: "Read it", url })).rejects.toBeInstanceOf(
			TypeError,
		);
	});

	test("hands general knowledge chat back without calling Browserbase", async () => {
		let calls = 0;
		const mock = client({
			search: {
				web: async () => {
					calls += 1;
					throw new Error("unexpected");
				},
			},
			fetchAPI: {
				create: async () => {
					calls += 1;
					throw new Error("unexpected");
				},
			},
			agents: {
				runs: {
					create: async () => {
						calls += 1;
						throw new Error("unexpected");
					},
				},
			},
		});
		const result = await router(mock).run({
			task: "Explain what a headless browser is",
		});
		expect(result.route).toBe("chat");
		expect(result.attempts).toEqual([]);
		expect(calls).toBe(0);
	});
	test("searches discovery tasks", async () => {
		const result = await router().run({
			task: "Find the latest Browserbase news",
		});
		expect(result.route).toBe("search");
		if (result.route === "search")
			expect(result.sources[0]?.url).toBe("https://browserbase.com");
	});

	test("fetches known URLs", async () => {
		const result = await router().run({
			task: "Summarize https://example.com/post",
		});
		expect(result.route).toBe("fetch");
	});

	test("runs an agent for interaction and emits replay", async () => {
		const result = await router(client(), { polling: { intervalMs: 0 } }).run({
			task: "Click through the site and download the report",
		});
		expect(result.route).toBe("agent");
		if (result.route === "agent")
			expect(result.replayUrl).toContain("session-1");
	});

	test("passes matched agent resultSchema unless run input overrides it", async () => {
		const agentSchema = {
			type: "object",
			required: ["answer", "sources"],
			properties: {
				answer: { type: "string" },
				sources: { type: "array" },
			},
		};
		const overrideSchema = {
			type: "object",
			required: ["summary"],
			properties: { summary: { type: "string" } },
		};
		const mock = client();
		const bodies: { agentId?: string; resultSchema?: unknown }[] = [];
		mock.agents.runs.create = (async (body: {
			task: string;
			agentId?: string;
			resultSchema?: unknown;
		}) => {
			bodies.push({
				agentId: body.agentId,
				resultSchema: body.resultSchema,
			});
			return {
				runId: "run-1",
				status: "PENDING",
				task: body.task,
				createdAt: "",
				updatedAt: "",
			};
		}) as never;

		const agents = [
			{
				agentId: "research",
				name: "Commerce researcher",
				description: "Compare product inventory and shipping across stores",
				resultSchema: agentSchema,
			},
		];
		const task =
			"Click through the portal and compare product inventory and shipping";

		await router(mock, { polling: { intervalMs: 0 }, agents }).run({ task });
		expect(bodies[0]).toEqual({
			agentId: "research",
			resultSchema: agentSchema,
		});

		await router(mock, { polling: { intervalMs: 0 }, agents }).run({
			task,
			resultSchema: overrideSchema,
		});
		expect(bodies[1]).toEqual({
			agentId: "research",
			resultSchema: overrideSchema,
		});
	});

	test("preserves the remote run ID when Agent polling times out", async () => {
		try {
			await createBrowserbaseRouter({
				client: client() as never,
				model,
				polling: { intervalMs: 0, timeoutMs: 0 },
			}).run({ task: "Click the download button" });
			expect.unreachable("expected RouterAggregateError");
		} catch (error) {
			expect(error).toBeInstanceOf(RouterAggregateError);
			if (error instanceof RouterAggregateError)
				expect(error.attempts[0]?.error).toMatchObject({
					code: "ROUTER_TIMEOUT",
					runId: "run-1",
				});
		}
	});

	test("does not escalate Search failures to Agent", async () => {
		const mock = client();
		mock.search.web = async () => {
			throw new Error("search unavailable");
		};
		try {
			await router(mock).run({ task: "Find current availability" });
			expect.unreachable("expected RouterAggregateError");
		} catch (error) {
			expect(error).toBeInstanceOf(RouterAggregateError);
			if (error instanceof RouterAggregateError) {
				expect(error.attempts).toHaveLength(1);
				expect(error.attempts[0]?.route).toBe("search");
			}
		}
	});

	test("does not fall back from an Agent failure", async () => {
		const mock = client();
		mock.agents.runs.create = async () => {
			throw new Error("agent unavailable");
		};
		try {
			await router(mock).run({ task: "Click the download button" });
			expect.unreachable("expected RouterAggregateError");
		} catch (error) {
			expect(error).toBeInstanceOf(RouterAggregateError);
			if (error instanceof RouterAggregateError)
				expect(error.attempts.map(({ route }) => route)).toEqual(["agent"]);
		}
	});

	test("falls back from Fetch to Agent after operational failure", async () => {
		const mock = client();
		mock.fetchAPI.create = async () => {
			throw Object.assign(new Error("fetch unavailable"), {
				name: "APIConnectionError",
			});
		};
		const result = await router(mock, { polling: { intervalMs: 0 } }).run({
			task: "Summarize https://example.com/post",
		});
		expect(result.route).toBe("agent");
		expect(result.decision.route).toBe("fetch");
		expect(result.attempts.map((attempt) => attempt.status)).toEqual([
			"failed",
			"succeeded",
		]);
	});

	test("preserves an explicit input URL when Fetch falls back to Agent", async () => {
		const mock = client();
		let createdTask = "";
		mock.fetchAPI.create = async () => {
			throw Object.assign(new Error("fetch unavailable"), {
				name: "APIConnectionError",
			});
		};
		mock.agents.runs.create = (async (body: { task: string }) => {
			createdTask = body.task;
			return {
				runId: "run-1",
				status: "PENDING",
				task: body.task,
				createdAt: "",
				updatedAt: "",
			};
		}) as never;
		const input = {
			task: "Summarize this page",
			url: "https://example.com/post",
		};
		const result = await router(mock, { polling: { intervalMs: 0 } }).run(
			input,
		);
		expect(result.route).toBe("agent");
		expect(createdTask).toContain(input.task);
		expect(createdTask.match(/https:\/\/example\.com\/post/g)).toHaveLength(1);
		expect(input.task).toBe("Summarize this page");
	});

	test("reports both failed attempts when Fetch and Agent fail", async () => {
		const mock = client();
		mock.fetchAPI.create = async () => {
			throw Object.assign(new Error("fetch unavailable"), {
				name: "APIConnectionError",
			});
		};
		mock.agents.runs.create = async () => {
			throw new Error("agent unavailable");
		};
		expect(
			router(mock).run({ task: "Summarize https://example.com/post" }),
		).rejects.toBeInstanceOf(RouterAggregateError);
	});

	for (const statusCode of [400, 401, 403, 404, 429]) {
		test(`does not fall back to Agent for Fetch HTTP ${statusCode}`, async () => {
			const mock = client();
			mock.fetchAPI.create = async () => ({
				id: "fetch-error",
				content: "",
				contentType: "text/plain",
				encoding: "utf-8",
				headers: {},
				statusCode,
			});
			try {
				await router(mock).run({ task: "Read https://example.com" });
				expect.unreachable("expected RouterAggregateError");
			} catch (error) {
				expect(error).toBeInstanceOf(RouterAggregateError);
				if (error instanceof RouterAggregateError)
					expect(error.attempts).toHaveLength(1);
			}
		});
	}

	test("does not let progress callback failures alter a successful run", async () => {
		const instance = createBrowserbaseRouter({
			client: client() as never,
			model,
			onProgress() {
				throw new Error("Slack unavailable");
			},
		});
		const result = await instance.run({
			task: "Find current Browserbase news",
		});
		expect(result.route).toBe("search");
		expect(result.attempts).toHaveLength(1);
	});

	test("does not escalate a partial successful search", async () => {
		const mock = client();
		mock.search.web = async () => ({
			query: "q",
			requestId: "empty",
			results: [],
		});
		const result = await router(mock).run({
			task: "Find current availability",
		});
		expect(result.route).toBe("search");
		if (result.route === "search")
			expect(result.limitations).not.toHaveLength(0);
		expect(result.attempts).toHaveLength(1);
	});

	test("rejects a malformed Fetch response without escalating to Agent", async () => {
		const mock = client();
		mock.fetchAPI.create = async () => ({ content: "page" }) as never;
		await expect(
			router(mock).run({ task: "Read https://example.com" }),
		).rejects.toBeInstanceOf(RouterAggregateError);
	});

	test("treats unreadable Fetch content as a terminal Fetch failure", async () => {
		const mock = client();
		const cyclic: { self?: unknown } = {};
		cyclic.self = cyclic;
		mock.fetchAPI.create = async () =>
			({ id: "fetch-1", statusCode: 200, content: cyclic }) as never;
		await expect(
			router(mock).run({ task: "Read https://example.com" }),
		).rejects.toBeInstanceOf(RouterAggregateError);
	});
});
