import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: {
			"@": fileURLToPath(new URL(".", import.meta.url)),
		},
	},
	test: {
		environment: "node",
		include: ["tests/unit/**/*.test.js"],
		clearMocks: true,
		restoreMocks: true,
		coverage: {
			provider: "v8",
			include: ["app/_utils/**/*.js", "app/_services/**/*.js"],
			reporter: ["text", "html"],
		},
	},
});
