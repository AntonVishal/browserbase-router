import type { RouteDecision, RouterAgent } from "./types.ts";

const STOP_WORDS = new Set([
	"a",
	"an",
	"and",
	"across",
	"for",
	"from",
	"in",
	"of",
	"on",
	"or",
	"the",
	"to",
	"with",
	"agent",
	"research",
	"researcher",
]);

export function selectManagedAgent(
	decision: RouteDecision,
	task: string,
	agents: RouterAgent[],
): RouteDecision {
	if (decision.route !== "agent") return decision;
	const taskWords = meaningfulWords(task);
	const best = agents
		.map((agent) => ({
			agent,
			score: [...meaningfulWords(`${agent.name} ${agent.description}`)].filter(
				(word) => taskWords.has(word),
			).length,
		}))
		.sort((a, b) => b.score - a.score)[0];
	return best && best.score >= 2
		? {
				...decision,
				agent: best.agent,
				reason: `${decision.reason} Matched custom agent “${best.agent.name}”: ${best.agent.description}`,
			}
		: decision;
}

function meaningfulWords(value: string): Set<string> {
	return new Set(
		(value.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(
			(word) => word.length >= 3 && !STOP_WORDS.has(word),
		),
	);
}
