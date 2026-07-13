import { defineConfig } from "tsdown";

export default defineConfig({
	entry: ["src/index.ts"],
	format: ["esm"],
	dts: true,
	clean: true,
	outputOptions: {
		codeSplitting: false,
	},
	deps: {
		onlyBundle: false,
		neverBundle: ["@browserbasehq/sdk", "ai", "zod"],
	},
});
