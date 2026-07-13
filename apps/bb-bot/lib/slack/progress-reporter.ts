import type { RunProgress } from "browserbase-router";
import type { Thread } from "chat";

interface StatusMessage {
	edit(content: { markdown: string }): Promise<unknown>;
	delete(): Promise<void>;
}

export interface SlackProgressReporter {
	onProgress(event: RunProgress): Promise<void>;
	handoff(): Promise<void>;
	failed(): Promise<void>;
	deliveryFailed(): Promise<void>;
	remove(): Promise<void>;
}

const ROUTE_WORKING: Record<string, string> = {
	chat: "_No Browserbase work needed…_",
	search: "_Searching the web…_",
	fetch: "_Reading the page…_",
	agent: "_Running a browser agent…_",
};

export async function createSlackProgressReporter(
	thread: Thread,
	options: { diagnostics?: boolean } = {},
): Promise<SlackProgressReporter> {
	const diagnostics = options.diagnostics ?? false;
	let status: StatusMessage | undefined;
	try {
		const posted = await thread.post({ markdown: "_Assessing capabilities…_" });
		if (isStatusMessage(posted)) status = posted;
	} catch {
		// Progress is observational; routing must still run when Slack is unavailable.
	}

	let lastMessage = "";
	let lastAgentStatus = "";
	const edit = async (markdown: string) => {
		if (!status || markdown === lastMessage) return;
		lastMessage = markdown;
		try {
			await status.edit({ markdown });
		} catch {
			// An edit failure must not alter the Browserbase result.
		}
	};

	return {
		async onProgress(event) {
			if (event.type === "route.selected") {
				if (diagnostics) {
					const confidence =
						event.data.assessmentSource === "model"
							? ` · ${Math.round(event.data.confidence * 100)}% confidence`
							: "";
					await edit(
						`*Route: ${event.data.route.toUpperCase()}* · ${event.data.assessmentSource}${confidence}`,
					);
					return;
				}
				await edit(
					ROUTE_WORKING[event.data.route] ?? "_Working on your request…_",
				);
				return;
			}
			if (event.type === "attempt.started") {
				if (diagnostics) {
					await edit(`_Running ${event.route.toUpperCase()}…_`);
					return;
				}
				await edit(ROUTE_WORKING[event.route] ?? "_Working on your request…_");
				return;
			}
			if (event.type === "attempt.failed") {
				if (diagnostics) {
					await edit(
						event.data.nextRoute
							? `_${event.route.toUpperCase()} failed · trying ${event.data.nextRoute.toUpperCase()}…_`
							: `_${event.route.toUpperCase()} failed_`,
					);
					return;
				}
				await edit(
					event.data.nextRoute
						? "_Retrying with a browser agent…_"
						: "_Still working…_",
				);
				return;
			}
			if (event.type === "agent.status") {
				const nextStatus = safeStatus(event.data.status);
				if (nextStatus === lastAgentStatus) return;
				lastAgentStatus = nextStatus;
				if (diagnostics) {
					await edit(`_Agent: ${nextStatus}_`);
					return;
				}
				await edit("_Browser agent is working…_");
				return;
			}
			if (event.type === "completed") {
				if (diagnostics) {
					await edit(`_${event.route.toUpperCase()} completed_`);
					return;
				}
				await edit("_Preparing your response…_");
			}
		},
		async handoff() {
			await edit("_Preparing your response…_");
		},
		async failed() {
			await edit("*Browserbase could not complete this request.*");
		},
		async deliveryFailed() {
			await edit(
				"*Browserbase completed, but the response could not be delivered.*",
			);
		},
		async remove() {
			if (!status) return;
			try {
				await status.delete();
			} catch {
				// Cleanup is observational and must not suppress the final answer.
			}
		},
	};
}

function isStatusMessage(value: unknown): value is StatusMessage {
	return (
		Boolean(value) &&
		typeof (value as StatusMessage).edit === "function" &&
		typeof (value as StatusMessage).delete === "function"
	);
}

function safeStatus(value: string): string {
	return (
		value
			.replace(/[^a-z0-9_-]/gi, "")
			.slice(0, 40)
			.toUpperCase() || "WORKING"
	);
}
