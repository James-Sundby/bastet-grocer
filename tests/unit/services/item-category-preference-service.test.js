import { describe, expect, it } from "vitest";
import {
	getItemCategoryPreferences,
	upsertItemCategoryPreference,
} from "@/app/_services/item-category-preference-service";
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

const columns = "name_key, category, updated_at";
const row = {
	name_key: "whole milk",
	category: "dairy",
	updated_at: "2026-01-01T00:00:00Z",
};
const mappedRow = {
	nameKey: row.name_key,
	category: row.category,
	updatedAt: row.updated_at,
};
const unexpected = { code: "42501", message: "Private permission details" };

describe("getItemCategoryPreferences", () => {
	it("scopes the query to the household and maps returned preferences", async () => {
		const second = { ...row, name_key: "yogurt" };
		const { supabase, query, response } = createSupabaseMock({
			data: [row, second],
		});
		query.order.mockResolvedValueOnce(response);
		expect(await getItemCategoryPreferences(supabase, "org-1")).toEqual([
			mappedRow,
			{ ...mappedRow, nameKey: "yogurt" },
		]);
		expect(supabase.from).toHaveBeenCalledExactlyOnceWith(
			"item_category_preferences",
		);
		expect(query.select).toHaveBeenCalledExactlyOnceWith(columns);
		expect(query.eq).toHaveBeenCalledExactlyOnceWith("org_id", "org-1");
		expect(query.order).toHaveBeenCalledExactlyOnceWith("name_key", {
			ascending: true,
		});
	});

	it("returns an empty collection", async () => {
		const { supabase, query, response } = createSupabaseMock({ data: [] });
		query.order.mockResolvedValueOnce(response);
		expect(await getItemCategoryPreferences(supabase, "org-1")).toEqual([]);
	});

	it("preserves database read errors", async () => {
		const { supabase, query, response } = createSupabaseMock({
			error: unexpected,
		});
		query.order.mockResolvedValueOnce(response);
		await expect(getItemCategoryPreferences(supabase, "org-1")).rejects.toBe(
			unexpected,
		);
	});

	it("requires an organization ID before reading", async () => {
		const { supabase } = createSupabaseMock();
		await expect(getItemCategoryPreferences(supabase, null)).rejects.toThrow(
			"Organization ID is required.",
		);
		expect(supabase.from).not.toHaveBeenCalled();
	});
});

describe("upsertItemCategoryPreference", () => {
	it("normalizes the key and uses the household/name conflict target with no protected metadata", async () => {
		const { supabase, query } = createSupabaseMock({ data: row });
		expect(
			await upsertItemCategoryPreference(
				supabase,
				"org-1",
				" WHOLE   Milk ",
				"dairy",
			),
		).toEqual(mappedRow);
		expect(supabase.from).toHaveBeenCalledExactlyOnceWith(
			"item_category_preferences",
		);
		expect(query.upsert).toHaveBeenCalledExactlyOnceWith(
			{ org_id: "org-1", name_key: "whole milk", category: "dairy" },
			{ onConflict: "org_id,name_key" },
		);
		expect(query.select).toHaveBeenCalledExactlyOnceWith(columns);
		expect(query.single).toHaveBeenCalledTimes(1);
	});

	it("returns the updated preference from the database when a category changes", async () => {
		const updated = {
			...row,
			category: "beverages",
			updated_at: "2026-01-02T00:00:00Z",
		};
		const { supabase, query } = createSupabaseMock({ data: updated });
		expect(
			await upsertItemCategoryPreference(
				supabase,
				"org-1",
				"Whole Milk",
				"beverages",
			),
		).toEqual({
			...mappedRow,
			category: updated.category,
			updatedAt: updated.updated_at,
		});
		expect(query.upsert).toHaveBeenCalledExactlyOnceWith(
			{ org_id: "org-1", name_key: row.name_key, category: "beverages" },
			{ onConflict: "org_id,name_key" },
		);
	});

	it("preserves an upsert permission error", async () => {
		const { supabase } = createSupabaseMock({ error: unexpected });
		await expect(
			upsertItemCategoryPreference(supabase, "org-1", "Milk", "dairy"),
		).rejects.toBe(unexpected);
	});

	it("requires an organization ID before upserting", async () => {
		const { supabase } = createSupabaseMock();
		await expect(
			upsertItemCategoryPreference(supabase, null, "Milk", "dairy"),
		).rejects.toThrow("Organization ID is required.");
		expect(supabase.from).not.toHaveBeenCalled();
	});

	it.each(["", "  ", "a".repeat(51)])(
		"rejects an invalid normalized key %s",
		async (name) => {
			const { supabase } = createSupabaseMock();
			await expect(
				upsertItemCategoryPreference(supabase, "org-1", name, "dairy"),
			).rejects.toThrow("Item name must be between 1 and 50 characters.");
			expect(supabase.from).not.toHaveBeenCalled();
		},
	);

	it("accepts the maximum normalized name length", async () => {
		const name = "a".repeat(50);
		const { supabase, query } = createSupabaseMock({
			data: { ...row, name_key: name },
		});
		expect(
			await upsertItemCategoryPreference(
				supabase,
				"org-1",
				` ${name} `,
				"dairy",
			),
		).toEqual({ ...mappedRow, nameKey: name });
		expect(query.upsert).toHaveBeenCalledExactlyOnceWith(
			{ org_id: "org-1", name_key: name, category: "dairy" },
			{ onConflict: "org_id,name_key" },
		);
	});
});
