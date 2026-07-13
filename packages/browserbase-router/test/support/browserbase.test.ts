import type Browserbase from "@browserbasehq/sdk";

type SearchResponse = {
	query: string;
	requestId: string;
	results: Array<Record<string, unknown>>;
};

type FetchResponse = {
	id: string;
	content: unknown;
	contentType?: string;
	encoding?: string;
	statusCode: number;
};

type AgentRun = {
	runId: string;
	status: string;
	task: string;
	createdAt: string;
	updatedAt: string;
	sessionId?: string;
	result?: Record<string, unknown>;
	cause?: { code?: string; message?: string };
};

export interface BrowserbaseFake {
	client: Browserbase;
	requests: {
		search: Array<{ query: string; numResults?: number }>;
		fetch: Array<{ url: string }>;
		agent: Array<{ task: string; agentId?: string; resultSchema?: unknown }>;
		messageCursors: Array<string | undefined>;
	};
	setSearch(handler: () => Promise<SearchResponse>): void;
	setFetch(handler: () => Promise<FetchResponse>): void;
	setCreate(
		handler: (input: {
			task: string;
			agentId?: string;
			resultSchema?: unknown;
		}) => Promise<AgentRun>,
	): void;
	setRetrieve(handler: () => Promise<AgentRun>): void;
	setMessages(
		handler: (
			cursor: string | undefined,
		) => Promise<{ data: Array<{ id: string }>; nextSince?: string | null }>,
	): void;
}

const pendingRun = (): AgentRun => ({
	runId: "run-1",
	status: "PENDING",
	task: "task",
	createdAt: "",
	updatedAt: "",
});

export function createBrowserbaseFake(): BrowserbaseFake {
	const requests: BrowserbaseFake["requests"] = {
		search: [],
		fetch: [],
		agent: [],
		messageCursors: [],
	};
	let search = async (): Promise<SearchResponse> => ({
		query: "query",
		requestId: "search-1",
		results: [{ url: "https://example.com" }],
	});
	let fetch = async (): Promise<FetchResponse> => ({
		id: "fetch-1",
		content: "page",
		statusCode: 200,
	});
	let create = async (_input: {
		task: string;
		agentId?: string;
		resultSchema?: unknown;
	}): Promise<AgentRun> => pendingRun();
	let retrieve = async (): Promise<AgentRun> => ({
		...pendingRun(),
		status: "COMPLETED",
	});
	let messages = async (
		_cursor: string | undefined,
	): Promise<{ data: Array<{ id: string }>; nextSince?: string | null }> => ({
		data: [],
		nextSince: null,
	});
	const client = {
		search: {
			web: async (input: { query: string; numResults?: number }) => {
				requests.search.push(input);
				return search();
			},
		},
		fetchAPI: {
			create: async (input: { url: string }) => {
				requests.fetch.push(input);
				return fetch();
			},
		},
		agents: {
			runs: {
				create: async (input: {
					task: string;
					agentId?: string;
					resultSchema?: unknown;
				}) => {
					requests.agent.push(input);
					return create(input);
				},
				listMessages: async (_runId: string, query: { since?: string }) => {
					requests.messageCursors.push(query.since);
					return messages(query.since);
				},
				retrieve: async () => retrieve(),
			},
		},
	} as unknown as Browserbase;
	return {
		client,
		requests,
		setSearch(handler) {
			search = handler;
		},
		setFetch(handler) {
			fetch = handler;
		},
		setCreate(handler) {
			create = handler;
		},
		setRetrieve(handler) {
			retrieve = handler;
		},
		setMessages(handler) {
			messages = handler;
		},
	};
}

export function completedRun(overrides: Partial<AgentRun> = {}): AgentRun {
	return { ...pendingRun(), status: "COMPLETED", ...overrides };
}
