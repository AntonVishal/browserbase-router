import type Browserbase from "@browserbasehq/sdk";
import type { RouteExecutor } from "../../domain/route-executor.ts";
import { extractHttpUrl } from "../../domain/task-normalization.ts";
import type {
	ExecutableRoute,
	ExecutionResult,
	RouteDecision,
	RunInput,
	SearchItem,
	Source,
} from "../../domain/types.ts";
import type { AgentRunPoller } from "./agent-run-poller.ts";

export class BrowserbaseExecutor implements RouteExecutor {
	constructor(
		private readonly client: Browserbase,
		private readonly poller: AgentRunPoller,
	) {}

	async execute(
		route: ExecutableRoute,
		input: RunInput,
		decision: RouteDecision,
	): Promise<ExecutionResult> {
		if (route === "search") return this.search(input, decision);
		if (route === "fetch") return this.fetch(input, decision);
		return this.agent(input, decision);
	}

	private async search(
		input: RunInput,
		decision: RouteDecision,
	): Promise<ExecutionResult> {
		const response = await this.client.search.web(
			{ query: input.task, numResults: 10 },
			{ signal: input.signal },
		);
		const results: SearchItem[] = response.results.flatMap((item) => {
			if (typeof item.url !== "string") return [];
			const snippet =
				Reflect.get(item, "snippet") ?? Reflect.get(item, "description");
			return [
				{
					...(typeof item.title === "string" ? { title: item.title } : {}),
					url: item.url,
					...(typeof snippet === "string" ? { snippet } : {}),
				},
			];
		});
		return {
			route: "search",
			decision,
			requestId: response.requestId,
			data: { results },
			sources: results.map(({ title, url }) => ({
				...(title ? { title } : {}),
				url,
			})),
			limitations: results.length
				? ["Search returns ranked links; the destination pages were not read."]
				: ["Search returned no results."],
		};
	}

	private async fetch(
		input: RunInput,
		decision: RouteDecision,
	): Promise<ExecutionResult> {
		const url = extractHttpUrl(input);
		if (!url)
			throw Object.assign(new Error("Fetch requires a URL"), {
				code: "MISSING_URL",
			});
		const response = await this.client.fetchAPI.create(
			{ url, format: "markdown", allowRedirects: true },
			{ signal: input.signal },
		);
		if (!Number.isInteger(response.statusCode))
			throw Object.assign(new Error("Fetch returned an invalid response"), {
				code: "FETCH_INVALID_RESPONSE",
			});
		if (response.statusCode >= 400)
			throw Object.assign(
				new Error(`Fetch returned HTTP ${response.statusCode}`),
				{
					code:
						response.statusCode >= 500 ? "FETCH_HTTP_5XX" : "FETCH_HTTP_4XX",
					status: response.statusCode,
				},
			);
		let content: string;
		try {
			content =
				typeof response.content === "string"
					? response.content
					: (JSON.stringify(response.content) ?? "");
		} catch {
			throw Object.assign(new Error("Fetch returned unreadable content"), {
				code: "FETCH_INVALID_RESPONSE",
			});
		}
		return {
			route: "fetch",
			decision,
			requestId: response.id,
			data: {
				statusCode: response.statusCode,
				content,
				...(typeof response.contentType === "string"
					? { contentType: response.contentType }
					: {}),
				...(typeof response.encoding === "string"
					? { encoding: response.encoding }
					: {}),
			},
			sources: [{ url }],
			limitations: content.trim()
				? []
				: ["The page returned no readable content."],
		};
	}

	private async agent(
		input: RunInput,
		decision: RouteDecision,
	): Promise<ExecutionResult> {
		const resultSchema = input.resultSchema ?? decision.agent?.resultSchema;
		const created = await this.client.agents.runs.create(
			{
				task: input.task,
				...(decision.agent ? { agentId: decision.agent.agentId } : {}),
				...(resultSchema ? { resultSchema } : {}),
			},
			{ signal: input.signal },
		);
		const { run, messages } = await this.poller.wait(
			created.runId,
			created,
			input.signal,
		);
		if (run.status !== "COMPLETED")
			throw Object.assign(
				new Error(run.cause?.message ?? `Agent Run ended with ${run.status}`),
				{
					code: run.cause?.code ?? run.status,
				},
			);
		return {
			route: "agent",
			decision,
			runId: run.runId,
			...(run.sessionId
				? {
						sessionId: run.sessionId,
						replayUrl: `https://browserbase.com/sessions/${run.sessionId}`,
					}
				: {}),
			messages,
			data: run.result ?? {},
			sources: collectSources(run.result),
			limitations: [],
		};
	}
}

function collectSources(value: unknown): Source[] {
	const sources = new Map<string, Source>();
	const visit = (item: unknown) => {
		if (typeof item === "string")
			for (const candidate of item.match(/https?:\/\/[^\s<>"']+/g) ?? []) {
				const url = candidate.replace(/[\]),.;!?]+$/, "");
				sources.set(url, { url });
			}
		else if (Array.isArray(item)) item.forEach(visit);
		else if (item && typeof item === "object")
			Object.values(item).forEach(visit);
	};
	visit(value);
	return [...sources.values()];
}
