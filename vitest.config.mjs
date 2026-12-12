import { fileURLToPath } from "node:url";
import { transformWithOxc } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
	// Next.js permits JSX in .js files. Transform those files before Vite's
	// import analysis; preserve source maps for V8 coverage.
	plugins: [
		{
			name: "bastet-test-jsx",
			enforce: "pre",
			transform(code, id) {
				if (!/\/app\/(?:components|_features|\(pages\))\/.*\.js$/.test(id))
					return;
				return transformWithOxc(code, id, {
					lang: "jsx",
					jsx: { runtime: "automatic" },
					sourcemap: true,
				});
			},
		},
	],
	oxc: { jsx: { runtime: "automatic" } },
	resolve: {
		alias: {
			"@": fileURLToPath(new URL(".", import.meta.url)),
		},
	},
	test: {
		environment: "node",
		include: ["tests/unit/**/*.test.js", "tests/react/**/*.test.{js,jsx}"],
		clearMocks: true,
		restoreMocks: true,
		coverage: {
			provider: "v8",
			include: [
				"app/_utils/**/*.js",
				"app/_services/**/*.js",
				"app/_hooks/**/*.js",
				"app/components/molecules/householdSessionGate.js",
				"app/components/molecules/itemEditorForm.js",
				"app/components/molecules/itemFields.js",
				"app/components/molecules/rapidItemForm.js",
				"app/components/molecules/quantityStepper.js",
				"app/components/molecules/itemCard.js",
				"app/components/organisms/itemSidebar.js",
				"app/components/organisms/itemCardList.js",
				"app/components/organisms/itemTable.js",
				"app/components/organisms/shoppingListManager.js",
				"app/components/organisms/rapidItemModal.js",
				"app/components/molecules/confirmationModal.js",
				"app/components/molecules/modalHeader.js",
				"app/components/molecules/syncWarning.js",
				"app/components/molecules/pageLoadAlert.js",
				"app/components/molecules/pageErrorFallback.js",
				"app/components/skeletons/groceryPageSkeleton.js",
				"app/components/templates/groceryPageShell.js",
				"app/components/atoms/toast.js",
				"app/components/atoms/clearCompletedButton.js",
				"app/components/atoms/deleteAllButton.js",
			],
			reporter: ["text", "html"],
		},
	},
});
