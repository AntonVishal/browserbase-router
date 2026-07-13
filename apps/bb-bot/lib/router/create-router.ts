import Browserbase from "@browserbasehq/sdk";
import { createGateway } from "ai";
import { createBrowserbaseRouter, type RunProgress } from "browserbase-router";
import { env } from "../../env";

export function createRouter(
	onProgress?: (event: RunProgress) => void | Promise<void>,
) {
	const gateway = createGateway({ apiKey: env.AI_GATEWAY_API_KEY });
	return createBrowserbaseRouter({
		client: new Browserbase({ apiKey: env.BROWSERBASE_API_KEY }),
		model: gateway(env.ROUTER_MODEL),
		onProgress,
	});
}
