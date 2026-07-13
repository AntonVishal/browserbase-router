import { expect, mock, test } from "bun:test";
import type { LanguageModel } from "ai";

let output: unknown = {
	hasExplicitUrl: false,
	requiresWebDiscovery: true,
	requiresFreshInformation: false,
	requiresBrowserInteraction: false,
	requiresAuthentication: false,
	requiresStateChange: false,
	requiresComplexResearch: false,
	confidence: 0.6,
	reason: "Needs sources",
};
const generateText = mock(async () => ({ output }));

mock.module("ai", () => ({
	generateText,
	Output: { object: () => ({}) },
}));

const { CapabilityAssessor } = await import(
	"../src/application/capability-assessor.ts"
);
const { RoutingPolicy } = await import("../src/application/routing-policy.ts");
const { ruleCapabilityAssessor } = await import(
	"../src/domain/rule-capability-assessor.ts"
);
const { ModelCapabilityAssessor } = await import(
	"../src/infrastructure/ai/model-capability-assessor.ts"
);
const model = "test/model" as LanguageModel;

test("default model assessor keeps route selection deterministic and fails safe", async () => {
	const policy = new RoutingPolicy(
		new CapabilityAssessor(
			ruleCapabilityAssessor,
			new ModelCapabilityAssessor(model),
		),
	);
	const assessed = await policy.classify({ task: "Clarify this request" });
	expect(assessed).toMatchObject({
		route: "search",
		assessmentSource: "model",
		confidence: 0.6,
	});
	expect(generateText).toHaveBeenCalledTimes(1);

	output = undefined;
	const fallback = await policy.classify({ task: "Clarify this request" });
	expect(fallback).toMatchObject({
		route: "search",
		assessmentSource: "fallback",
		confidence: 0,
	});
});
