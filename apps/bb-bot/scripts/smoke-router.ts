import { createRouter } from "../lib/router/create-router";

const checks: Array<{
	name: string;
	task: string;
	expectedRoute: "chat" | "search" | "fetch" | "agent";
}> = [
	{
		name: "general knowledge uses Chat handoff",
		task: "Explain what a headless browser is",
		expectedRoute: "chat",
	},
	{
		name: "discovery uses Search",
		task: "Find the latest Browserbase Agents posts",
		expectedRoute: "search",
	},
	{
		name: "URL summary uses Fetch",
		task: "Summarise this https://www.browserbase.com/blog/introducing-browserbase-agents",
		expectedRoute: "fetch",
	},
	{
		name: "login workflow uses Agent",
		task: "Log in and download the invoice",
		expectedRoute: "agent",
	},
];

if (process.argv.includes("--live-agent")) {
	checks.push({
		name: "live managed research Agent",
		task: "Log in to the staging portal and download the latest invoice PDF",
		expectedRoute: "agent",
	});
}

for (const check of checks) {
	const result = await createRouter().run({ task: check.task });
	if (result.route !== check.expectedRoute) {
		throw new Error(
			`${check.name}: expected ${check.expectedRoute}, received ${result.route}`,
		);
	}
	console.log(
		JSON.stringify({
			name: check.name,
			route: result.route,
			assessmentSource: result.decision.assessmentSource,
			durationMs: result.durationMs,
			...(result.route !== "chat" ? { sources: result.sources.length } : {}),
		}),
	);
}
