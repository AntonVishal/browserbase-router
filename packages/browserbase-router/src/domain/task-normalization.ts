const LEADING_SLACK_MENTION_PATTERN =
	/^(?:(?:<@[A-Z0-9]+>|@[A-Z0-9]+)\s*[:,;.!-]?\s*)+/i;

/** Removes transport-only Slack mention syntax before capability assessment. */
export function normalizeTask(task: string): string {
	return task.trim().replace(LEADING_SLACK_MENTION_PATTERN, "").trim();
}

/**
 * Extracts the first HTTP(S) URL from an explicit input, Slack link, or task.
 * Slack labels and sentence punctuation are intentionally excluded.
 */
export function extractHttpUrl(input: {
	task: string;
	url?: string;
}): string | undefined {
	const task = normalizeTask(input.task);
	const candidate =
		input.url?.trim() ||
		task.match(/<(https?:\/\/[^>|]+)(?:\|[^>]+)?>/i)?.[1] ||
		task.match(/https?:\/\/[^\s<>|]+/i)?.[0];
	return candidate?.replace(/[\])>,.;!?]+$/, "");
}
