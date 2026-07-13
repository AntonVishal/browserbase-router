import { decideRoute } from "../domain/routing-policy.ts";
import type { RouteDecision, RouterAgent, RunInput } from "../domain/types.ts";
import type { CapabilityAssessor } from "./capability-assessor.ts";

export class RoutingPolicy {
	constructor(
		private readonly assessor: CapabilityAssessor,
		private readonly agents: RouterAgent[] = [],
	) {}

	async classify(input: RunInput): Promise<RouteDecision> {
		return decideRoute(
			await this.assessor.assess(input),
			input.task,
			this.agents,
		);
	}
}
