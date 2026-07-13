import {
	type AssessedCapabilities,
	type CapabilityAssessmentAdapter,
	RULE_CONFIDENCE_FLOOR,
	unavailableAssessment,
} from "../domain/capability-assessment.ts";
import type { RunInput } from "../domain/types.ts";

export class CapabilityAssessor {
	constructor(
		private readonly rules: CapabilityAssessmentAdapter,
		private readonly model: CapabilityAssessmentAdapter,
	) {}

	async assess(input: RunInput): Promise<AssessedCapabilities> {
		const deterministic = await this.rules.assess(input);
		if (deterministic && deterministic.confidence >= RULE_CONFIDENCE_FLOOR)
			return { ...deterministic, assessmentSource: "rules" };
		try {
			const assessed = await this.model.assess(input);
			if (!assessed) throw new Error("Capability assessment was unavailable");
			return { ...assessed, assessmentSource: "model" };
		} catch {
			return { ...unavailableAssessment(), assessmentSource: "fallback" };
		}
	}
}
