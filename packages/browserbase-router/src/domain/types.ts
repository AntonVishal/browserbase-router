export type Route = "chat" | "search" | "fetch" | "agent";
export type ExecutableRoute = Exclude<Route, "chat">;
export type Latency = "fast" | "moderate" | "slow";
export type AssessmentSource = "rules" | "model" | "fallback";

export interface CapabilityAssessment {
	hasExplicitUrl: boolean;
	requiresWebDiscovery: boolean;
	requiresFreshInformation: boolean;
	requiresBrowserInteraction: boolean;
	requiresAuthentication: boolean;
	requiresStateChange: boolean;
	requiresComplexResearch: boolean;
}

export type ReasonCode =
	| "NO_EXTERNAL_CAPABILITY_REQUIRED"
	| "KNOWN_URL_READ"
	| "WEB_DISCOVERY_REQUIRED"
	| "COMPLEX_RESEARCH_REQUIRED"
	| "BROWSER_INTERACTION_REQUIRED";

export interface RouterAgent {
	agentId: string;
	name: string;
	description: string;
	resultSchema?: Record<string, unknown>;
}

export interface RouteDecision {
	route: Route;
	assessmentSource: AssessmentSource;
	confidence: number;
	reasonCode: ReasonCode;
	reason: string;
	expectedLatency: Latency;
	capabilities: CapabilityAssessment;
	agent?: RouterAgent;
}

export interface RouterErrorShape {
	name: string;
	message: string;
	code?: string;
	status?: number;
	runId?: string;
}

export interface Attempt {
	route: ExecutableRoute;
	startedAt: string;
	durationMs: number;
	status: "succeeded" | "failed";
	error?: RouterErrorShape;
}

export interface Source {
	title?: string;
	url: string;
}

export interface SearchItem {
	title?: string;
	url: string;
	snippet?: string;
}

interface ProgressBase {
	timestamp: string;
	route: Route;
	message: string;
}

export type RunProgress =
	| (ProgressBase & {
			type: "route.selected";
			data: RouteDecision;
	  })
	| (ProgressBase & { type: "attempt.started" })
	| (ProgressBase & {
			type: "attempt.failed";
			data: { error: RouterErrorShape; nextRoute?: ExecutableRoute };
	  })
	| (ProgressBase & {
			type: "agent.status";
			data: { runId: string; status: string };
	  })
	| (ProgressBase & {
			type: "agent.message";
			data: unknown;
	  })
	| (ProgressBase & { type: "completed" });

export type ProgressType = RunProgress["type"];

type WithoutTimestamp<Progress> = Progress extends RunProgress
	? Omit<Progress, "timestamp">
	: never;
export type RunProgressInput = WithoutTimestamp<RunProgress>;

interface BaseResult {
	decision: RouteDecision;
	attempts: Attempt[];
	durationMs: number;
	sources: Source[];
	limitations: string[];
}

export interface SearchResult extends BaseResult {
	route: "search";
	requestId: string;
	data: { results: SearchItem[] };
}

export interface FetchResult extends BaseResult {
	route: "fetch";
	requestId: string;
	data: {
		statusCode: number;
		content: string;
		contentType?: string;
		encoding?: string;
	};
}

export interface AgentResult extends BaseResult {
	route: "agent";
	runId: string;
	sessionId?: string;
	replayUrl?: string;
	messages: unknown[];
	data: Record<string, unknown>;
}

export interface ChatHandoffResult {
	route: "chat";
	decision: RouteDecision;
	attempts: [];
	durationMs: number;
}

export type RoutedResult =
	| ChatHandoffResult
	| SearchResult
	| FetchResult
	| AgentResult;
export type ExecutionResult =
	| Omit<SearchResult, "attempts" | "durationMs">
	| Omit<FetchResult, "attempts" | "durationMs">
	| Omit<AgentResult, "attempts" | "durationMs">;

export interface RouteExecutionResults {
	search: Omit<SearchResult, "attempts" | "durationMs">;
	fetch: Omit<FetchResult, "attempts" | "durationMs">;
	agent: Omit<AgentResult, "attempts" | "durationMs">;
}

export interface RunInput {
	task: string;
	url?: string;
	resultSchema?: Record<string, unknown>;
	signal?: AbortSignal;
}

export interface RouterOptions {
	polling?: { intervalMs?: number; timeoutMs?: number };
	onProgress?: (event: RunProgress) => void | Promise<void>;
	logger?: (event: RunProgress) => void;
}

export interface BrowserbaseRouter {
	classify(input: RunInput): Promise<RouteDecision>;
	run(input: RunInput): Promise<RoutedResult>;
}
