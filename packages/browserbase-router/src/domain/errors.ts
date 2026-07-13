import type { Attempt, RouterErrorShape } from "./types.ts";

export class RouterAggregateError extends Error {
	readonly attempts: Attempt[];

	constructor(attempts: Attempt[]) {
		super(`Browserbase routing failed after ${attempts.length} attempts`);
		this.name = "RouterAggregateError";
		this.attempts = attempts;
	}
}

export function normalizeError(error: unknown): RouterErrorShape {
	const code = (error as { code?: unknown } | null)?.code;
	const status = (error as { status?: unknown } | null)?.status;
	const runId = (error as { runId?: unknown } | null)?.runId;
	return {
		name: error instanceof Error ? error.name : "Error",
		message: error instanceof Error ? error.message : String(error),
		...(typeof code === "string" ? { code } : {}),
		...(typeof status === "number" ? { status } : {}),
		...(typeof runId === "string" ? { runId } : {}),
	};
}
