import {
	type AssessedCapabilities,
	unavailableAssessment,
} from "./capability-assessment.ts";
import { selectManagedAgent } from "./managed-agent-selection.ts";
import { extractHttpUrl } from "./task-normalization.ts";
import type {
	ExecutableRoute,
	Latency,
	ReasonCode,
	Route,
	RouteDecision,
	RouterAgent,
	RunInput,
} from "./types.ts";

/** Model assessments below this floor fail safe to Search. */
export const MODEL_CONFIDENCE_FLOOR = 0.5;

const expectedLatency: Record<Route, Latency> = {
	chat: "fast",
	search: "fast",
	fetch: "fast",
	agent: "slow",
};

/**
 * Applies fail-safes to model Capability Assessments before Route Decision:
 * low confidence → Search fallback; Chat is never chosen from model alone.
 */
export function applyModelFailSafes(
	assessment: AssessedCapabilities,
): AssessedCapabilities {
	if (assessment.assessmentSource !== "model") return assessment;
	if (assessment.confidence < MODEL_CONFIDENCE_FLOOR) {
		const safe = unavailableAssessment();
		return {
			...safe,
			assessmentSource: "fallback",
			reason: `Model confidence ${assessment.confidence.toFixed(2)} was below ${MODEL_CONFIDENCE_FLOOR}; defaulting to web search.`,
		};
	}
	const { capabilities } = assessment;
	const wouldBeChat =
		!capabilities.requiresAuthentication &&
		!capabilities.requiresStateChange &&
		!capabilities.requiresBrowserInteraction &&
		!capabilities.requiresComplexResearch &&
		!capabilities.hasExplicitUrl &&
		!capabilities.requiresWebDiscovery &&
		!capabilities.requiresFreshInformation;
	if (!wouldBeChat) return assessment;
	return {
		capabilities: {
			...capabilities,
			requiresWebDiscovery: true,
		},
		confidence: assessment.confidence,
		reason: `${assessment.reason} Model-only Chat is disallowed; defaulting to web search.`,
		assessmentSource: "model",
	};
}

export function decideRoute(
	assessment: AssessedCapabilities,
	task: string,
	agents: RouterAgent[] = [],
): RouteDecision {
	const safe = applyModelFailSafes(assessment);
	const { capabilities } = safe;
	let route: Route;
	let reasonCode: ReasonCode;
	if (
		capabilities.requiresAuthentication ||
		capabilities.requiresStateChange ||
		capabilities.requiresBrowserInteraction
	) {
		route = "agent";
		reasonCode = "BROWSER_INTERACTION_REQUIRED";
	} else if (capabilities.requiresComplexResearch) {
		route = "agent";
		reasonCode = "COMPLEX_RESEARCH_REQUIRED";
	} else if (capabilities.hasExplicitUrl) {
		route = "fetch";
		reasonCode = "KNOWN_URL_READ";
	} else if (
		capabilities.requiresWebDiscovery ||
		capabilities.requiresFreshInformation
	) {
		route = "search";
		reasonCode = "WEB_DISCOVERY_REQUIRED";
	} else {
		route = "chat";
		reasonCode = "NO_EXTERNAL_CAPABILITY_REQUIRED";
	}
	return selectManagedAgent(
		{
			route,
			assessmentSource: safe.assessmentSource,
			confidence: safe.confidence,
			reasonCode,
			reason: safe.reason,
			expectedLatency: expectedLatency[route],
			capabilities,
		},
		task,
		agents,
	);
}

export function extractUrl(input: RunInput): string | undefined {
	return extractHttpUrl(input);
}

export function fallbackFor(
	route: ExecutableRoute,
): ExecutableRoute | undefined {
	return route === "fetch" ? "agent" : undefined;
}

export function shouldFallbackFromFetch(error: unknown): boolean {
	const candidate = error as {
		status?: unknown;
		code?: unknown;
		name?: unknown;
	} | null;
	if (typeof candidate?.status === "number") return candidate.status >= 500;
	if (
		candidate?.name === "APIConnectionError" ||
		candidate?.name === "InternalServerError"
	)
		return true;
	return (
		candidate?.code === "FETCH_HTTP_5XX" ||
		candidate?.code === "ECONNRESET" ||
		candidate?.code === "ETIMEDOUT"
	);
}
