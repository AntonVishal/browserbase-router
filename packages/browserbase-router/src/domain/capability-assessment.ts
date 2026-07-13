import type {
	AssessmentSource,
	CapabilityAssessment,
	RunInput,
} from "./types.ts";

/** Rule matches below this floor escalate to the model assessor. */
export const RULE_CONFIDENCE_FLOOR = 0.6;

export interface CapabilityMatch {
	capabilities: CapabilityAssessment;
	confidence: number;
	reason: string;
}

export interface AssessedCapabilities extends CapabilityMatch {
	assessmentSource: AssessmentSource;
}

export interface CapabilityAssessmentAdapter {
	assess(
		input: RunInput,
	): CapabilityMatch | undefined | Promise<CapabilityMatch | undefined>;
}

export function capabilityMatch(
	overrides: Partial<CapabilityAssessment>,
	reason: string,
	confidence = 1,
): CapabilityMatch {
	return {
		capabilities: normalizeCapabilities(overrides),
		confidence,
		reason,
	};
}

export function normalizeCapabilities(
	value: Partial<CapabilityAssessment>,
): CapabilityAssessment {
	const normalized = {
		hasExplicitUrl: false,
		requiresWebDiscovery: false,
		requiresFreshInformation: false,
		requiresBrowserInteraction: false,
		requiresAuthentication: false,
		requiresStateChange: false,
		requiresComplexResearch: false,
		...value,
	};
	normalized.requiresBrowserInteraction ||=
		normalized.requiresAuthentication || normalized.requiresStateChange;
	return normalized;
}

export function unavailableAssessment(): CapabilityMatch {
	return capabilityMatch(
		{ requiresWebDiscovery: true },
		"The request was safely routed to web search because capability classification was unavailable.",
		0,
	);
}
