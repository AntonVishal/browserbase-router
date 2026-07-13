import type { RouterOptions, RunProgressInput } from "../domain/types.ts";

export function createProgressReporter(options: RouterOptions) {
	return async (event: RunProgressInput): Promise<void> => {
		const progress = { ...event, timestamp: new Date().toISOString() };
		try {
			options.logger?.(progress);
		} catch {
			// Reporting is observational and must not change routing behavior.
		}
		try {
			await options.onProgress?.(progress);
		} catch {
			// Consumers can record their own reporting errors without failing a run.
		}
	};
}
