import { describe, expect, test } from "bun:test";
import type { RunProgress } from "browserbase-router";
import { createSlackProgressReporter } from "../lib/slack/progress-reporter";

function fakeThread(editFails = false) {
	const edits: string[] = [];
	let deleted = false;
	return {
		edits,
		get deleted() {
			return deleted;
		},
		thread: {
			async post() {
				return {
					async edit({ markdown }: { markdown: string }) {
						edits.push(markdown);
						if (editFails) throw new Error("Slack edit unavailable");
					},
					async delete() {
						deleted = true;
					},
				};
			},
		} as never,
	};
}

const base = { timestamp: new Date().toISOString(), route: "agent" as const };

const agentSelected: RunProgress = {
	...base,
	type: "route.selected",
	message: "Needs interaction",
	data: {
		route: "agent",
		assessmentSource: "model",
		confidence: 0.84,
		reasonCode: "BROWSER_INTERACTION_REQUIRED",
		reason: "Needs interaction",
		expectedLatency: "slow",
		capabilities: {
			hasExplicitUrl: false,
			requiresWebDiscovery: false,
			requiresFreshInformation: false,
			requiresBrowserInteraction: true,
			requiresAuthentication: false,
			requiresStateChange: false,
			requiresComplexResearch: false,
		},
	},
};

describe("single-message Slack progress", () => {
	test("hides route diagnostics from users by default", async () => {
		const fake = fakeThread();
		const reporter = await createSlackProgressReporter(fake.thread);
		const events: RunProgress[] = [
			agentSelected,
			{ ...base, type: "attempt.started", message: "Starting agent." },
			{
				...base,
				type: "agent.status",
				message: "running",
				data: { runId: "run-1", status: "RUNNING" },
			},
			{
				...base,
				type: "agent.status",
				message: "running",
				data: { runId: "run-1", status: "RUNNING" },
			},
			{
				...base,
				type: "agent.message",
				message: "new message",
				data: { secret: "ignored" },
			},
			{ ...base, type: "completed", message: "done" },
		];
		for (const event of events) await reporter.onProgress(event);

		expect(fake.edits.join("\n")).not.toContain("Route:");
		expect(fake.edits.join("\n")).not.toContain("confidence");
		expect(fake.edits.join("\n")).not.toContain("model");
		expect(fake.edits).toEqual([
			"_Running a browser agent…_",
			"_Browser agent is working…_",
			"_Preparing your response…_",
		]);
	});

	test("renders operator diagnostics only when enabled", async () => {
		const fake = fakeThread();
		const reporter = await createSlackProgressReporter(fake.thread, {
			diagnostics: true,
		});
		const events: RunProgress[] = [
			agentSelected,
			{ ...base, type: "attempt.started", message: "Starting agent." },
			{
				...base,
				type: "agent.status",
				message: "running",
				data: { runId: "run-1", status: "RUNNING" },
			},
			{ ...base, type: "completed", message: "done" },
		];
		for (const event of events) await reporter.onProgress(event);
		await reporter.onProgress({
			...base,
			type: "agent.status",
			message: "unknown",
			data: { runId: "run-1", status: "!!!" },
		});

		expect(fake.edits).toEqual([
			"*Route: AGENT* · model · 84% confidence",
			"_Running AGENT…_",
			"_Agent: RUNNING_",
			"_AGENT completed_",
			"_Agent: WORKING_",
		]);
	});

	test("shows Fetch fallback without exposing route names by default", async () => {
		const fake = fakeThread(true);
		const reporter = await createSlackProgressReporter(fake.thread);
		await expect(
			reporter.onProgress({
				timestamp: new Date().toISOString(),
				type: "attempt.failed",
				route: "fetch",
				message: "server error",
				data: {
					error: { name: "Error", message: "server error" },
					nextRoute: "agent",
				},
			}),
		).resolves.toBeUndefined();
		expect(fake.edits[0]).toBe("_Retrying with a browser agent…_");
	});

	test("shows a terminal attempt failure without a fallback", async () => {
		const fake = fakeThread();
		const reporter = await createSlackProgressReporter(fake.thread);
		await reporter.onProgress({
			timestamp: new Date().toISOString(),
			type: "attempt.failed",
			route: "search",
			message: "down",
			data: { error: { name: "Error", message: "down" } },
		});
		expect(fake.edits).toEqual(["_Still working…_"]);
	});

	test("continues without a usable Slack status message", async () => {
		const thread = {
			async post() {
				return { edit: "not a function" };
			},
		} as never;
		const reporter = await createSlackProgressReporter(thread);
		await reporter.handoff();
		await reporter.failed();
		await reporter.deliveryFailed();
		await reporter.remove();
	});

	test("isolates Slack post and delete failures", async () => {
		const unavailableThread = {
			async post() {
				throw new Error("Slack unavailable");
			},
		} as never;
		const unavailable = await createSlackProgressReporter(unavailableThread);
		await unavailable.failed();

		const deleteFailureThread = {
			async post() {
				return {
					async edit() {},
					async delete() {
						throw new Error("cannot delete");
					},
				};
			},
		} as never;
		const reporter = await createSlackProgressReporter(deleteFailureThread);
		await reporter.remove();
	});
});
