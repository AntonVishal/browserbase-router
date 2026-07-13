import { normalizeError, RouterAggregateError } from "../domain/errors.ts";
import type { RouteExecutor } from "../domain/route-executor.ts";
import {
	fallbackFor,
	shouldFallbackFromFetch,
} from "../domain/routing-policy.ts";
import type {
	Attempt,
	BrowserbaseRouter,
	ExecutableRoute,
	RoutedResult,
	RunInput,
} from "../domain/types.ts";
import type { createProgressReporter } from "./progress-reporter.ts";
import type { RoutingPolicy } from "./routing-policy.ts";

type ProgressReporter = ReturnType<typeof createProgressReporter>;

export class DefaultBrowserbaseRouter implements BrowserbaseRouter {
	constructor(
		private readonly policy: RoutingPolicy,
		private readonly executor: RouteExecutor,
		private readonly report: ProgressReporter,
	) {}

	classify(input: RunInput) {
		return this.policy.classify(input);
	}

	async run(input: RunInput): Promise<RoutedResult> {
		if (!input.task.trim()) throw new TypeError("task must not be empty");
		if (input.url) assertHttpUrl(input.url);
		const startedAt = Date.now();
		const decision = await this.policy.classify(input);
		await this.report({
			type: "route.selected",
			route: decision.route,
			message: decision.reason,
			data: decision,
		});
		if (decision.route === "chat")
			return {
				route: "chat",
				decision,
				attempts: [],
				durationMs: Date.now() - startedAt,
			};
		const attempts: Attempt[] = [];
		const routes: ExecutableRoute[] = [decision.route];
		const fallback = fallbackFor(decision.route);
		if (fallback) routes.push(fallback);

		for (const route of routes) {
			const attemptStartedAt = Date.now();
			await this.report({
				type: "attempt.started",
				route,
				message: `Starting ${route}.`,
			});
			try {
				const executionInput =
					route === "agent" && decision.route === "fetch"
						? withFallbackUrl(input)
						: input;
				const result = await this.executor.execute(
					route,
					executionInput,
					decision,
				);
				attempts.push({
					route,
					startedAt: new Date(attemptStartedAt).toISOString(),
					durationMs: Date.now() - attemptStartedAt,
					status: "succeeded",
				});
				await this.report({
					type: "completed",
					route,
					message: `${route} completed.`,
				});
				return {
					...result,
					attempts,
					durationMs: Date.now() - startedAt,
				};
			} catch (error) {
				const willFallback =
					route === "fetch" &&
					Boolean(fallback) &&
					shouldFallbackFromFetch(error);
				const attempt = {
					route,
					startedAt: new Date(attemptStartedAt).toISOString(),
					durationMs: Date.now() - attemptStartedAt,
					status: "failed",
					error: normalizeError(error),
				} satisfies Attempt;
				attempts.push(attempt);
				await this.report({
					type: "attempt.failed",
					route,
					message: attempt.error.message,
					data: {
						error: attempt.error,
						...(willFallback && fallback ? { nextRoute: fallback } : {}),
					},
				});
				if (input.signal?.aborted) throw error;
				if (route === "fetch" && !willFallback) break;
			}
		}
		throw new RouterAggregateError(attempts);
	}
}

function withFallbackUrl(input: RunInput): RunInput {
	const url = input.url?.trim();
	if (!url || input.task.includes(url)) return input;
	return { ...input, task: `${input.task}\n\nStart at: ${url}` };
}

function assertHttpUrl(value: string): void {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new TypeError("url must be a valid HTTP(S) URL");
	}
	if (url.protocol !== "http:" && url.protocol !== "https:")
		throw new TypeError("url must be a valid HTTP(S) URL");
}
