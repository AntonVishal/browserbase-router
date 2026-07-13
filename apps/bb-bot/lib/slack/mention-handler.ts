import {
	type BrowserbaseRouter,
	normalizeTask,
	type RunProgress,
} from "browserbase-router";
import type { Message, MessageContext, Thread } from "chat";
import {
	createRouterPresentation,
	type RoutingOutcome,
} from "../presentation/router-presentation";
import { createSlackProgressReporter } from "./progress-reporter";

export type SendMention = (
	input: string,
	options: { thread: Thread; title?: string },
) => Promise<unknown>;

export type RouterFactory = (
	onProgress: (event: RunProgress) => void | Promise<void>,
) => Pick<BrowserbaseRouter, "run">;

export function createMentionHandler(
	send: SendMention,
	createRouter: RouterFactory,
	options: { diagnostics?: boolean } = {},
) {
	const diagnostics = options.diagnostics ?? false;
	return async (thread: Thread, message: Message, context?: MessageContext) => {
		const mentions = [...(context?.skipped ?? []), message];
		for (const [index, mention] of mentions.entries()) {
			const task = normalizeTask(mention.text);
			const progress = await createSlackProgressReporter(thread, {
				diagnostics,
			});
			const router = createRouter(progress.onProgress);
			let outcome: RoutingOutcome;
			try {
				const result = await router.run({ task });
				outcome = { ok: true, result };
			} catch (error) {
				outcome = { ok: false, error };
				await progress.failed();
			}
			const presentation = createRouterPresentation(task, outcome, options);

			try {
				if (presentation.status === "succeeded") await progress.handoff();
				await send(presentation.prompt, {
					thread,
					...(index === 0 ? { title: "Browserbase Router task" } : {}),
				});
				if (presentation.status === "succeeded") await progress.remove();
			} catch {
				if (presentation.status === "succeeded") {
					await progress.deliveryFailed();
					await postDeliveryFailure(thread);
				}
			}
		}
	};
}

/** @deprecated Prefer `normalizeTask` from `browserbase-router`. */
export const normalizeSlackTask = normalizeTask;

async function postDeliveryFailure(thread: Thread): Promise<void> {
	try {
		await thread.post({
			markdown:
				"Browserbase routing succeeded, but Eve could not generate the Slack response. Please try again.",
		});
	} catch {
		// The channel is unavailable; there is no further in-scope delivery path.
	}
}
