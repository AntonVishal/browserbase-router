import type Browserbase from "@browserbasehq/sdk";
import type { RunProgressInput } from "../../domain/types.ts";

const TERMINAL_STATUSES = new Set([
	"COMPLETED",
	"FAILED",
	"STOPPED",
	"TIMED_OUT",
]);
type ProgressReporter = (event: RunProgressInput) => Promise<void>;

export class AgentRunPoller {
	constructor(
		private readonly client: Browserbase,
		private readonly report: ProgressReporter,
		private readonly intervalMs: number,
		private readonly timeoutMs: number,
	) {}

	async wait(
		runId: string,
		initialRun: Awaited<ReturnType<Browserbase["agents"]["runs"]["create"]>>,
		signal?: AbortSignal,
	) {
		const messages: unknown[] = [];
		const seenMessageIds = new Set<string>();
		let cursor: string | undefined;
		let run = initialRun;
		const deadline = Date.now() + this.timeoutMs;
		const deadlineController = new AbortController();
		const deadlineTimer = setTimeout(
			() => deadlineController.abort(),
			Math.max(0, this.timeoutMs),
		);
		const requestSignal = signal
			? AbortSignal.any([signal, deadlineController.signal])
			: deadlineController.signal;

		try {
			while (true) {
				if (Date.now() >= deadline) throw timeoutError(runId);

				try {
					const page = await this.client.agents.runs.listMessages(
						runId,
						cursor ? { since: cursor } : {},
						{ signal: requestSignal },
					);
					for (const item of page.data) {
						if (seenMessageIds.has(item.id)) continue;
						seenMessageIds.add(item.id);
						messages.push(item);
						await this.report({
							type: "agent.message",
							route: "agent",
							message: "Agent produced a new progress message.",
							data: item,
						});
					}
					if (page.nextSince) cursor = page.nextSince;
				} catch (error) {
					if (requestSignal.aborted) throw error;
				}

				if (TERMINAL_STATUSES.has(run.status)) break;

				await abortableDelay(this.intervalMs, requestSignal);
				run = await this.client.agents.runs.retrieve(runId, {
					signal: requestSignal,
				});
				await this.report({
					type: "agent.status",
					route: "agent",
					message: `Agent Run is ${run.status.toLowerCase()}.`,
					data: { runId, status: run.status },
				});
			}
			return { run, messages };
		} catch (error) {
			if (deadlineController.signal.aborted && !signal?.aborted)
				throw timeoutError(runId);
			throw error;
		} finally {
			clearTimeout(deadlineTimer);
		}
	}
}

function timeoutError(runId: string) {
	return Object.assign(new Error("Agent Run polling timed out"), {
		code: "ROUTER_TIMEOUT",
		runId,
	});
}

function abortableDelay(
	milliseconds: number,
	signal?: AbortSignal,
): Promise<void> {
	return new Promise((resolve, reject) => {
		const onAbort = () => {
			clearTimeout(timeout);
			cleanup();
			reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
		};
		const cleanup = () => signal?.removeEventListener("abort", onAbort);
		const timeout = setTimeout(() => {
			cleanup();
			resolve();
		}, milliseconds);
		if (signal?.aborted) return onAbort();
		signal?.addEventListener("abort", onAbort, { once: true });
	});
}
