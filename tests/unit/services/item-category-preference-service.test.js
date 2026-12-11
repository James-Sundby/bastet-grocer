import { describe, expect, it } from "vitest";
import { upsertItemCategoryPreference } from "@/app/_services/item-category-preference-service";
import { createSupabaseMock } from "./supabaseMock";

describe("upsertItemCategoryPreference validation", () => {
	it.each([42, true, { name: "Milk" }, { value: ["Milk"] }])(
		"rejects non-text name %s",
		async (value) => {
			const { supabase } = createSupabaseMock();
			await expect(
				upsertItemCategoryPreference(
					supabase,
					"org-1",
					value?.value ?? value,
					"dairy",
				),
			).rejects.toThrow("Item name must be between 1 and 50 characters.");
			expect(supabase.from).not.toHaveBeenCalled();
		},
	);
	it("rejects an invalid category before upsert", async () => {
		const { supabase } = createSupabaseMock();
		await expect(
			upsertItemCategoryPreference(supabase, "org-1", "Milk", false),
		).rejects.toThrow("Invalid category.");
		expect(supabase.from).not.toHaveBeenCalled();
	});
});
