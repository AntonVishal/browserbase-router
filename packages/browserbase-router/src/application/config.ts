import type Browserbase from "@browserbasehq/sdk";
import type { LanguageModel } from "ai";
import type { RouterAgent, RouterOptions } from "../domain/types.ts";

export interface BrowserbaseRouterConfig extends RouterOptions {
	client: Browserbase;
	model: LanguageModel;
	agents?: RouterAgent[];
}
