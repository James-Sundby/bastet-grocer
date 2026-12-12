import { describe, expect, it } from "vitest";
import {
	addQuickAddItem,
	addQuickAddToShoppingList,
	changeQuickAddQuantity,
	removeQuickAddItem,
	updateQuickAddItem,
} from "@/app/_services/quick-add-service";
import { getFriendlyErrorMessage } from "@/app/_utils/errorHandling";
import { createSupabaseMock } from "./supabaseMock";

const item = { name: "Cheese", quantity: 1, category: "dairy", note: "" };
const row = { ...item, id: "quick-1", updated_at: "2026-01-01T00:00:00Z" };
const fallback = "Could not save changes.";
const overflowMessage =
	"This item is already in your Quick Adds. Adding this quantity would exceed the maximum of 99.";
const duplicateMessage =
	"An item with that name is already in your Quick Adds. Choose a different name or update the existing item.";
const quantityError = {
	code: "P0001",
	message: "Quick add not found or quantity must stay between 1 and 99.",
};
const unexpected = { code: "XX000", message: "Private database details" };

describe("addQuickAddItem", () => {
	it.each(["created", "updated"])(
		"returns a successful %s result at quantity 99",
		async (action) => {
			const { supabase, query } = createSupabaseMock({
				data: { ...row, quantity: 99, action },
			});
			const input = { ...item, quantity: action === "created" ? 99 : 1 };
			const result = await addQuickAddItem(supabase, input);
			expect(result).toEqual({
				...item,
				id: row.id,
				quantity: 99,
				updatedAt: row.updated_at,
				action,
			});
			expect(supabase.rpc).toHaveBeenCalledWith(
				"add_or_increment_quick_add_item",
				{
					p_name: item.name,
					p_quantity: input.quantity,
					p_category: item.category,
					p_note: item.note,
				},
			);
			expect(query.single).toHaveBeenCalledTimes(1);
		},
	);

	it("explains combined quantity overflow and preserves the database error", async () => {
		const error = {
			code: "P0001",
			message: "Quantity must stay between 1 and 99.",
		};
		const { supabase } = createSupabaseMock({ error });
		const result = addQuickAddItem(supabase, item);
		await expect(result).rejects.toMatchObject({
			message: overflowMessage,
			cause: error,
		});
		await result.catch((failure) => {
			expect(failure.cause).toBe(error);
			expect(getFriendlyErrorMessage(failure, fallback)).toBe(overflowMessage);
		});
	});

	it("rejects an invalid submitted quantity before contacting the database", async () => {
		const { supabase } = createSupabaseMock();
		await expect(
			addQuickAddItem(supabase, { ...item, quantity: 100 }),
		).rejects.toThrow("Quantity must be a whole number between 1 and 99.");
		expect(supabase.rpc).not.toHaveBeenCalled();
	});

	it.each([
		unexpected,
		{ code: "42501", message: "Quantity must stay between 1 and 99." },
		{ code: "P0001", message: "Different error" },
	])("does not translate unrelated errors: %s", async (error) => {
		const { supabase } = createSupabaseMock({ error });
		await expect(addQuickAddItem(supabase, item)).rejects.toBe(error);
	});
});

describe("removeQuickAddItem", () => {
	it("returns the removed item ID", async () => {
		const { supabase, query } = createSupabaseMock({ data: { id: row.id } });
		expect(await removeQuickAddItem(supabase, row.id)).toBe(row.id);
		expect(query.eq).toHaveBeenCalledWith("id", row.id);
		expect(query.maybeSingle).toHaveBeenCalledTimes(1);
	});
	it("explains a zero-row result without claiming the item was deleted", async () => {
		const { supabase } = createSupabaseMock();
		await expect(removeQuickAddItem(supabase, row.id)).rejects.toThrow(
			"This Quick Add is no longer available or cannot be removed. Refresh your Quick Adds and try again.",
		);
	});
	it("preserves a real database error", async () => {
		const { supabase } = createSupabaseMock({ error: unexpected });
		await expect(removeQuickAddItem(supabase, row.id)).rejects.toBe(unexpected);
	});
});

describe("changeQuickAddQuantity", () => {
	it("returns the new quantity", async () => {
		const { supabase } = createSupabaseMock({
			data: { id: row.id, quantity: 2 },
		});
		expect(await changeQuickAddQuantity(supabase, row.id, 1)).toEqual({
			id: row.id,
			quantity: 2,
		});
		expect(supabase.rpc).toHaveBeenCalledWith("change_quick_add_quantity", {
			p_item_id: row.id,
			p_delta: 1,
		});
	});
	it.each([-1, 1])(
		"preserves ambiguity for a failed quantity change (%s)",
		async (delta) => {
			const { supabase } = createSupabaseMock({ error: quantityError });
			await expect(
				changeQuickAddQuantity(supabase, row.id, delta),
			).rejects.toMatchObject({
				message:
					"The Quick Add may be unavailable or the new quantity would be outside 1–99. Refresh your Quick Adds and try again.",
				cause: quantityError,
			});
		},
	);
	it("preserves unrelated errors", async () => {
		const { supabase } = createSupabaseMock({ error: unexpected });
		await expect(changeQuickAddQuantity(supabase, row.id, 1)).rejects.toBe(
			unexpected,
		);
	});
});

describe("updateQuickAddItem", () => {
	it("keeps the concurrent edit guard and returns the updated item", async () => {
		const { supabase, query } = createSupabaseMock({ data: row });
		expect(
			await updateQuickAddItem(supabase, row.id, item, row.updated_at),
		).toEqual({ ...item, id: row.id, updatedAt: row.updated_at });
		expect(query.eq).toHaveBeenCalledWith("updated_at", row.updated_at);
	});
	it("rejects a missing edit timestamp before contacting the database", async () => {
		const { supabase } = createSupabaseMock();
		await expect(
			updateQuickAddItem(supabase, row.id, item, null),
		).rejects.toThrow(
			"This Quick Add is out of date. Refresh your Quick Adds and reopen the editor.",
		);
		expect(supabase.from).not.toHaveBeenCalled();
	});
	it("explains a stale or unavailable record", async () => {
		const { supabase } = createSupabaseMock();
		await expect(
			updateQuickAddItem(supabase, row.id, item, row.updated_at),
		).rejects.toThrow(
			"This Quick Add may have changed or become unavailable. Refresh your Quick Adds and reopen the editor.",
		);
	});
	it("explains a duplicate name while preserving the original error", async () => {
		const error = { code: "23505", message: "Private constraint details" };
		const { supabase } = createSupabaseMock({ error });
		await expect(
			updateQuickAddItem(supabase, row.id, item, row.updated_at),
		).rejects.toMatchObject({ message: duplicateMessage, cause: error });
	});
	it("preserves unrelated database errors", async () => {
		const { supabase } = createSupabaseMock({ error: unexpected });
		await expect(
			updateQuickAddItem(supabase, row.id, item, row.updated_at),
		).rejects.toBe(unexpected);
	});
});

describe("addQuickAddToShoppingList", () => {
	it("preserves a missing Quick Add error for contextual display", async () => {
		const error = { code: "P0001", message: "Quick add item not found." };
		const { supabase } = createSupabaseMock({ error });
		await expect(
			addQuickAddToShoppingList(supabase, row.id, "list-1"),
		).rejects.toBe(error);
		expect(getFriendlyErrorMessage(error, fallback)).toBe(
			"This Quick Add is no longer available. Refresh your Quick Adds and try again.",
		);
	});
});

describe("invalid Quick Add mutation inputs", () => {
	it("rejects scientific notation before calling the RPC", async () => {
		const { supabase } = createSupabaseMock();
		await expect(
			addQuickAddItem(supabase, { ...item, quantity: "1e1" }),
		).rejects.toThrow("Quantity must be a whole number between 1 and 99.");
		expect(supabase.rpc).not.toHaveBeenCalled();
	});
	it("rejects an invalid category type before updating", async () => {
		const { supabase } = createSupabaseMock();
		await expect(
			updateQuickAddItem(
				supabase,
				row.id,
				{ ...item, category: false },
				row.updated_at,
			),
		).rejects.toThrow("Invalid category.");
		expect(supabase.from).not.toHaveBeenCalled();
	});
});

describe("quantity RPC contracts", () => {
	it.each([
		[
			"Quick add item not found.",
			"This Quick Add is no longer available. Refresh your Quick Adds and try again.",
		],
		["Quantity cannot be below 1.", "Quantity cannot be below 1."],
		["Quantity cannot exceed 99.", "Quantity cannot exceed 99."],
	])(
		"preserves the distinct Quick Add quantity error: %s",
		async (message, friendly) => {
			const error = { code: "P0001", message };
			const { supabase } = createSupabaseMock({ error });
			await expect(changeQuickAddQuantity(supabase, row.id, 1)).rejects.toBe(
				error,
			);
			expect(getFriendlyErrorMessage(error, fallback)).toBe(friendly);
		},
	);
	it("preserves overflow when sending to a shopping list", async () => {
		const error = {
			code: "P0001",
			message: "Shopping item combined quantity exceeds 99.",
		};
		const { supabase } = createSupabaseMock({ error });
		await expect(
			addQuickAddToShoppingList(supabase, row.id, "list-1"),
		).rejects.toBe(error);
		expect(getFriendlyErrorMessage(error, fallback)).toBe(
			"This item is already on your shopping list. Adding this quantity would exceed the maximum of 99.",
		);
	});
});
