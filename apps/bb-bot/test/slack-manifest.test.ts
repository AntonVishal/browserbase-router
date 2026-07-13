import { expect, test } from "bun:test";

test("Slack manifest subscribes only to explicit mentions with minimal scopes", async () => {
	const manifest = await Bun.file(
		new URL("../slack-app-manifest.yaml", import.meta.url),
	).text();
	expect(manifest).toContain("bot_events: [app_mention]");
	expect(manifest).toContain(
		"bot: [app_mentions:read, chat:write, channels:read, groups:read, users:read]",
	);
	expect(manifest).not.toContain("message.channels");
	expect(manifest).not.toContain("message.groups");
	expect(manifest).not.toContain(":history");
});
