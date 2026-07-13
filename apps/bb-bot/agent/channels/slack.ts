import { createSlackAdapter } from "@chat-adapter/slack";
import { createRedisState } from "@chat-adapter/state-redis";
import { chatSdkChannel } from "eve/channels/chat-sdk";
import { env } from "../../env";
import { createRouter } from "../../lib/router/create-router";
import { createMentionHandler } from "../../lib/slack/mention-handler";

export const { bot, channel, send } = chatSdkChannel({
	userName: "bb",
	adapters: {
		slack: createSlackAdapter({
			botToken: env.SLACK_BOT_TOKEN,
			signingSecret: env.SLACK_SIGNING_SECRET,
		}),
	},
	state: createRedisState({ url: env.REDIS_URL }),
	concurrency: {
		strategy: "queue",
		maxQueueSize: 20,
		onQueueFull: "drop-oldest",
		queueEntryTtlMs: 5 * 60_000,
	},
});

bot.onNewMention(
	createMentionHandler(send, createRouter, {
		diagnostics: false,
	}),
);

export default channel;
