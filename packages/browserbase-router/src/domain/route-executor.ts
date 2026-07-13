import type {
	ExecutableRoute,
	ExecutionResult,
	RouteDecision,
	RunInput,
} from "./types.ts";

export interface RouteExecutor {
	execute(
		route: ExecutableRoute,
		input: RunInput,
		decision: RouteDecision,
	): Promise<ExecutionResult>;
}
