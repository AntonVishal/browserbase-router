import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
	server: {
		SLACK_BOT_TOKEN: z.string().startsWith("xoxb-"),
		SLACK_SIGNING_SECRET: z.string().min(1),
		REDIS_URL: z.url(),
		BROWSERBASE_API_KEY: z.string().min(1),
		AI_GATEWAY_API_KEY: z.string().min(1).optional(),
		ROUTER_MODEL: z.string().min(1).default("deepseek/deepseek-v4-flash"),
	},
	runtimeEnv: process.env,
	emptyStringAsUndefined: true,
});
