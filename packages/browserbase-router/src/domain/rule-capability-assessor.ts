import {
	type CapabilityAssessmentAdapter,
	capabilityMatch,
} from "./capability-assessment.ts";
import { extractHttpUrl, normalizeTask } from "./task-normalization.ts";
import type { RunInput } from "./types.ts";

const INTERACTION_PATTERN =
	/\b(click(?:\s+(?:on|the))?|tap(?:\s+(?:on|the))?|press(?:\s+the)?|select(?:\s+the)?|scroll(?:\s+(?:to|down|up))?|navigate\s+to|interact\s+with|download\s+(?:a|an|the|this|that|my))\b/i;
const AUTHENTICATION_PATTERN =
	/\b(log[\s-]?in(?:to)?|sign[\s-]?in(?:to)?|after\s+(?:I|you)\s+(?:log|sign)[\s-]?in|authenticated\s+(?:page|site|session|portal|account))\b/i;
const STATE_CHANGE_PATTERN =
	/\b(submit\s+(?:the\s+)?(?:form|application|order|request)|fill\s+(?:in|out|the)\b|upload\s+(?:a|an|the|my)\b|(?:purchase|buy)\s+(?:a|an|the|this|that)\b|(?:book|reserve)\s+(?:a|an|the|this|that|my)\b|check\s*out\b|send\s+(?:the|this|that|my)\s+(?:message|email|form)|(?:change|delete|create|update)\s+(?:the|this|that|my)\s+(?:account|profile|setting|record|subscription|order))\b/i;
const DISCOVERY_PATTERN =
	/\b(find|search|discover|look up|who|where|recommend|compare|research|posts?|articles?)\b/i;
const FRESHNESS_PATTERN =
	/\b(latest|current|today|recent|newest|now|this week|this month|news|pric(?:e|es|ing)|availability)\b/i;
const FACT_LOOKUP_PATTERN =
	/\b(?:i (?:want|need) to know|(?:career|total) (?:runs|goals|points|stats?|statistics)|debut date|records?|standings?)\b/i;
const COMPLEX_RESEARCH_PATTERN =
	/\b(?:multi[- ]step|comprehensive|in[- ]depth|deep research)\b/i;
const MULTI_SOURCE_PATTERN =
	/\b(?:across|multiple|several|both)\b[^.!?]{0,80}\b(?:sources?|sites?|pages?|vendors?|products?)\b|\b(?:sources?|sites?|pages?|vendors?|products?)\b[^.!?]{0,80}\b(?:across|multiple|several|both)\b/i;
const URL_READ_PATTERN =
	/\b(?:summari[sz]e|summary|read|review|this one|this article|this page|that article|that page)\b/i;
const POST_READ_ACTION_PATTERN =
	/\b(?:then|and)\s+(?:email|message|send|forward|post|tweet|share)\b|\bemail\s+me\b/i;
const GENERAL_KNOWLEDGE_PATTERN =
	/^(what is|what are|how does|how do|why does|why do|explain|define|tell me about)\b/i;
const NEGATED_ACTION_PATTERN =
	/\b(?:do\s+not|don't|never|without)\s+(?:click|tap|press|select|scroll|navigate|interact|download|log[\s-]?in|sign[\s-]?in|submit|fill|upload|purchase|buy|book|reserve|check\s*out|send|change|delete|create|update)\b/i;
const REPORTED_ACTION_PATTERN =
	/\b(?:(?:I|we)\s+saw|it\s+says?|page\s+says?|button\s+says?|error\s+message|the\s+(?:text|words?)|mentions?)\b[^.!?]{0,80}\b(?:click|tap|press|select|scroll|navigate|interact|download|log[\s-]?in|sign[\s-]?in|submit|fill|upload|purchase|buy|book|reserve|check\s*out)\b/i;

export const ruleCapabilityAssessor: CapabilityAssessmentAdapter = {
	assess(input: RunInput) {
		const task = normalizeTask(input.task);
		const intentText = task
			.replace(/<https?:\/\/[^>]+>/gi, " ")
			.replace(/https?:\/\/[^\s<>]+/gi, " ");
		const hasExplicitUrl = Boolean(extractHttpUrl(input));
		const requiresAuthentication = AUTHENTICATION_PATTERN.test(intentText);
		const requiresStateChange = STATE_CHANGE_PATTERN.test(intentText);
		const requiresBrowserInteraction =
			INTERACTION_PATTERN.test(intentText) ||
			requiresAuthentication ||
			requiresStateChange;
		const looksLikeGeneralKnowledge = GENERAL_KNOWLEDGE_PATTERN.test(
			intentText.trim(),
		);

		if (
			requiresBrowserInteraction &&
			(looksLikeGeneralKnowledge ||
				NEGATED_ACTION_PATTERN.test(intentText) ||
				REPORTED_ACTION_PATTERN.test(intentText))
		)
			return undefined;
		if (requiresBrowserInteraction)
			return capabilityMatch(
				{
					hasExplicitUrl,
					requiresBrowserInteraction: true,
					requiresAuthentication,
					requiresStateChange,
				},
				"The request requires browser interaction, authentication, or a state-changing workflow.",
				1,
			);
		const requiresWebDiscovery =
			DISCOVERY_PATTERN.test(intentText) ||
			FACT_LOOKUP_PATTERN.test(intentText);
		const requiresFreshInformation = FRESHNESS_PATTERN.test(intentText);
		if (hasExplicitUrl && URL_READ_PATTERN.test(intentText)) {
			if (POST_READ_ACTION_PATTERN.test(intentText)) return undefined;
			return capabilityMatch(
				{ hasExplicitUrl: true },
				"The request asks to read or summarize the supplied URL.",
				1,
			);
		}
		if (hasExplicitUrl && (requiresWebDiscovery || requiresFreshInformation))
			return undefined;
		if (hasExplicitUrl)
			return capabilityMatch(
				{ hasExplicitUrl: true },
				"The request provides a URL and does not require browser interaction.",
				0.85,
			);
		if (requiresComplexResearch(intentText))
			return capabilityMatch(
				{ requiresComplexResearch: true },
				"The request requires multi-part research and reconciliation across sources.",
				0.9,
			);
		if (requiresWebDiscovery && requiresFreshInformation)
			return capabilityMatch(
				{ requiresWebDiscovery, requiresFreshInformation },
				"The request requires web discovery and fresh information.",
				0.85,
			);
		if (requiresWebDiscovery || requiresFreshInformation)
			return capabilityMatch(
				{ requiresWebDiscovery, requiresFreshInformation },
				"The request may require web discovery or fresh information.",
				0.55,
			);
		if (looksLikeGeneralKnowledge)
			return capabilityMatch(
				{},
				"The request is a general knowledge question and requires no external capability.",
				0.7,
			);
		return undefined;
	},
};

function requiresComplexResearch(task: string): boolean {
	if (COMPLEX_RESEARCH_PATTERN.test(task)) return true;
	return (
		/\bresearch\b/i.test(task) &&
		MULTI_SOURCE_PATTERN.test(task) &&
		/\b(?:reconcil|cross[- ]check|synthes)/i.test(task)
	);
}
