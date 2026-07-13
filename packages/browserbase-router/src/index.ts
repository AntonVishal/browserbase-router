import { DefaultBrowserbaseRouter } from "./application/browserbase-router.ts";
import { CapabilityAssessor } from "./application/capability-assessor.ts";
import type { BrowserbaseRouterConfig } from "./application/config.ts";
import { createProgressReporter } from "./application/progress-reporter.ts";
import { RoutingPolicy } from "./application/routing-policy.ts";
import { ruleCapabilityAssessor } from "./domain/rule-capability-assessor.ts";
import type { BrowserbaseRouter } from "./domain/types.ts";
import { ModelCapabilityAssessor } from "./infrastructure/ai/model-capability-assessor.ts";
import { AgentRunPoller } from "./infrastructure/browserbase/agent-run-poller.ts";
import { BrowserbaseExecutor } from "./infrastructure/browserbase/browserbase-executor.ts";

export function createBrowserbaseRouter(
	config: BrowserbaseRouterConfig,
): BrowserbaseRouter {
	const report = createProgressReporter(config);
	const poller = new AgentRunPoller(
		config.client,
		report,
		config.polling?.intervalMs ?? 2_000,
		config.polling?.timeoutMs ?? 300_000,
	);
	const executor = new BrowserbaseExecutor(config.client, poller);
	return new DefaultBrowserbaseRouter(
		new RoutingPolicy(
			new CapabilityAssessor(
				ruleCapabilityAssessor,
				new ModelCapabilityAssessor(config.model),
			),
			config.agents ?? [],
		),
		executor,
		report,
	);
}

export type { BrowserbaseRouterConfig } from "./application/config.ts";
export { RULE_CONFIDENCE_FLOOR } from "./domain/capability-assessment.ts";
export { RouterAggregateError } from "./domain/errors.ts";
export { MODEL_CONFIDENCE_FLOOR } from "./domain/routing-policy.ts";
export { extractHttpUrl, normalizeTask } from "./domain/task-normalization.ts";
export type {
	AgentResult,
	AssessmentSource,
	Attempt,
	BrowserbaseRouter,
	CapabilityAssessment,
	ChatHandoffResult,
	ExecutableRoute,
	FetchResult,
	Latency,
	ProgressType,
	ReasonCode,
	Route,
	RouteDecision,
	RoutedResult,
	RouterAgent,
	RouterErrorShape,
	RouterOptions,
	RunInput,
	RunProgress,
	SearchItem,
	SearchResult,
	Source,
} from "./domain/types.ts";
