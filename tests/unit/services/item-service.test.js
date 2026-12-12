import { describe, expect, it } from "vitest";
import {
	addItem,
	changeItemQuantity,
	clearCompletedItems,
	clearShoppingList,
	removeItem,
	updateItem,
	updateItemStatus,
} from "@/app/_services/item-service";
import { getFriendlyErrorMessage } from "@/app/_utils/errorHandling";
import { createSupabaseMock } from "./supabaseMock";

const item = { name: "Cheese", quantity: 1, category: "dairy", note: "" };
const row = {
	...item,
	id: "item-1",
	completed: false,
	updated_at: "2026-01-01T00:00:00Z",
};
const mappedRow = {
	...item,
	id: row.id,
	completed: false,
	updatedAt: row.updated_at,
};
const unexpected = { code: "XX000", message: "Private database details" };
const quantityError = {
	code: "P0001",
	message: "Item not found or quantity must stay between 1 and 99.",
};

describe("addItem", () => {
	it("keeps the RPC result as the source of truth for quantity", async () => {
		const { supabase } = createSupabaseMock({ data: { ...row, quantity: 99 } });
		expect(await addItem(supabase, "org-1", "list-1", item)).toEqual({
			...mappedRow,
			quantity: 99,
		});
	});
});

describe("removeItem", () => {
	it("returns the removed ID", async () => {
		const { supabase, query } = createSupabaseMock({ data: { id: row.id } });
		expect(await removeItem(supabase, row.id)).toBe(row.id);
		expect(query.eq).toHaveBeenCalledWith("id", row.id);
		expect(query.maybeSingle).toHaveBeenCalledTimes(1);
	});
	it("explains a zero-row result without claiming deletion", async () => {
		const { supabase } = createSupabaseMock();
		await expect(removeItem(supabase, row.id)).rejects.toThrow(
			"This item is no longer available or cannot be removed. Refresh your shopping list and try again.",
		);
	});
	it("preserves a real database error", async () => {
		const { supabase } = createSupabaseMock({ error: unexpected });
		await expect(removeItem(supabase, row.id)).rejects.toBe(unexpected);
	});
});

describe("updateItemStatus", () => {
	it("returns the updated completion status", async () => {
		const { supabase, query } = createSupabaseMock({
			data: { ...row, completed: true },
		});
		expect(await updateItemStatus(supabase, row.id, true)).toEqual({
			id: row.id,
			completed: true,
			updatedAt: row.updated_at,
		});
		expect(query.update).toHaveBeenCalledWith({ completed: true });
		expect(query.maybeSingle).toHaveBeenCalledTimes(1);
	});
	it("explains a zero-row result", async () => {
		const { supabase } = createSupabaseMock();
		await expect(updateItemStatus(supabase, row.id, true)).rejects.toThrow(
			"This item is no longer available or cannot be updated. Refresh your shopping list and try again.",
		);
	});
	it("preserves a real database error", async () => {
		const { supabase } = createSupabaseMock({ error: unexpected });
		await expect(updateItemStatus(supabase, row.id, true)).rejects.toBe(
			unexpected,
		);
	});
});

describe("changeItemQuantity", () => {
	it("returns the updated quantity and timestamp", async () => {
		const { supabase } = createSupabaseMock({ data: { ...row, quantity: 2 } });
		expect(await changeItemQuantity(supabase, row.id, 1)).toEqual({
			id: row.id,
			quantity: 2,
			updatedAt: row.updated_at,
		});
		expect(supabase.rpc).toHaveBeenCalledWith("change_item_quantity", {
			p_item_id: row.id,
			p_delta: 1,
		});
	});
	it.each([-1, 1])(
		"preserves ambiguity for a failed quantity change (%s)",
		async (delta) => {
			const { supabase } = createSupabaseMock({ error: quantityError });
			await expect(
				changeItemQuantity(supabase, row.id, delta),
			).rejects.toMatchObject({
				message:
					"The item may be unavailable or the new quantity would be outside 1–99. Refresh your shopping list and try again.",
				cause: quantityError,
			});
		},
	);
	it("does not translate unrelated database errors", async () => {
		const { supabase } = createSupabaseMock({ error: unexpected });
		await expect(changeItemQuantity(supabase, row.id, 1)).rejects.toBe(
			unexpected,
		);
	});
});

describe("updateItem", () => {
	it("keeps the concurrent edit guard and returns the updated item", async () => {
		const { supabase, query } = createSupabaseMock({ data: row });
		expect(await updateItem(supabase, row.id, item, row.updated_at)).toEqual(
			mappedRow,
		);
		expect(query.eq).toHaveBeenCalledWith("updated_at", row.updated_at);
	});
	it("rejects a missing timestamp before contacting the database", async () => {
		const { supabase } = createSupabaseMock();
		await expect(updateItem(supabase, row.id, item, null)).rejects.toThrow(
			"This item is out of date. Refresh your shopping list and reopen the editor.",
		);
		expect(supabase.from).not.toHaveBeenCalled();
	});
	it("explains a stale or unavailable record", async () => {
		const { supabase } = createSupabaseMock();
		await expect(
			updateItem(supabase, row.id, item, row.updated_at),
		).rejects.toThrow(
			"This item may have changed or become unavailable. Refresh your shopping list and reopen the editor.",
		);
	});
	it("explains a duplicate name and preserves the original error", async () => {
		const error = { code: "23505", message: "Private constraint details" };
		const { supabase } = createSupabaseMock({ error });
		await expect(
			updateItem(supabase, row.id, item, row.updated_at),
		).rejects.toMatchObject({
			message:
				"An item with that name is already on your shopping list. Choose a different name or update the existing item.",
			cause: error,
		});
	});
	it("preserves unrelated errors", async () => {
		const { supabase } = createSupabaseMock({ error: unexpected });
		await expect(
			updateItem(supabase, row.id, item, row.updated_at),
		).rejects.toBe(unexpected);
	});
});

describe("bulk clearing", () => {
	it.each([0, 2])(
		"returns the completed-item deletion count (%s)",
		async (count) => {
			const { supabase } = createSupabaseMock();
			supabase.rpc.mockResolvedValue({ data: count, error: null });
			expect(await clearCompletedItems(supabase, "list-1")).toBe(count);
		},
	);
	it("still rejects a zero-row clear of the entire list", async () => {
		const { supabase, query } = createSupabaseMock();
		query.select.mockResolvedValue({ data: [], error: null });
		await expect(clearShoppingList(supabase, "list-1")).rejects.toThrow(
			"No items were removed. Refresh your shopping list and try again.",
		);
	});
});

describe("invalid item mutation inputs", () => {
	it("rejects a coerced quantity before calling the add RPC", async () => {
		const { supabase } = createSupabaseMock();
		await expect(
			addItem(supabase, "org-1", "list-1", { ...item, quantity: true }),
		).rejects.toThrow("Quantity must be a whole number between 1 and 99.");
		expect(supabase.rpc).not.toHaveBeenCalled();
	});
	it("rejects a malformed note before updating an item", async () => {
		const { supabase } = createSupabaseMock();
		await expect(
			updateItem(supabase, row.id, { ...item, note: 42 }, row.updated_at),
		).rejects.toThrow("Note must be text.");
		expect(supabase.from).not.toHaveBeenCalled();
	});
	it("rejects string completion on add rather than coercing it to true", async () => {
		const { supabase } = createSupabaseMock();
		await expect(
			addItem(supabase, "org-1", "list-1", { ...item, completed: "false" }),
		).rejects.toThrow("Invalid item completion status.");
		expect(supabase.rpc).not.toHaveBeenCalled();
	});
	it("rejects string completion on update", async () => {
		const { supabase } = createSupabaseMock();
		await expect(updateItemStatus(supabase, row.id, "false")).rejects.toThrow(
			"Invalid item completion status.",
		);
		expect(supabase.from).not.toHaveBeenCalled();
	});
	it.each([true, false])(
		"preserves explicit boolean completion %s",
		async (completed) => {
			const { supabase } = createSupabaseMock({ data: { ...row, completed } });
			await addItem(supabase, "org-1", "list-1", { ...item, completed });
			expect(supabase.rpc).toHaveBeenCalledWith("add_or_increment_item", {
				p_list_id: "list-1",
				p_name: item.name,
				p_quantity: item.quantity,
				p_category: item.category,
				p_note: item.note,
				p_completed: completed,
			});
		},
	);
});

describe("quantity RPC contracts", () => {
	it("preserves overflow from addItem for contextual display", async () => {
		const error = {
			code: "P0001",
			message: "Shopping item combined quantity exceeds 99.",
		};
		const { supabase } = createSupabaseMock({ error });
		await expect(addItem(supabase, "org-1", "list-1", item)).rejects.toBe(
			error,
		);
		expect(getFriendlyErrorMessage(error, "fallback")).toBe(
			"This item is already on your shopping list. Adding this quantity would exceed the maximum of 99.",
		);
	});
	it.each([
		[
			"Item not found.",
			"This item is no longer available. Refresh your shopping list and try again.",
		],
		["Quantity cannot be below 1.", "Quantity cannot be below 1."],
		["Quantity cannot exceed 99.", "Quantity cannot exceed 99."],
	])("preserves the distinct quantity error: %s", async (message, friendly) => {
		const error = { code: "P0001", message };
		const { supabase } = createSupabaseMock({ error });
		await expect(changeItemQuantity(supabase, row.id, 1)).rejects.toBe(error);
		expect(getFriendlyErrorMessage(error, "fallback")).toBe(friendly);
	});
});
