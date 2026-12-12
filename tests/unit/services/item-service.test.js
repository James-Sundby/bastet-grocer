import { describe, expect, it } from "vitest";
import {
	addItem,
	changeItemQuantity,
	clearCompletedItems,
	clearShoppingList,
	getShoppingList,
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
		const { supabase, query } = createSupabaseMock({
			data: { ...row, quantity: 99 },
		});
		expect(
			await addItem(supabase, "org-1", "list-1", {
				...item,
				name: " Cheese ",
				quantity: " 01 ",
				category: " DAIRY ",
				note: "  ",
			}),
		).toEqual({
			...mappedRow,
			quantity: 99,
		});
		expect(supabase.rpc).toHaveBeenCalledExactlyOnceWith(
			"add_or_increment_item",
			{
				p_list_id: "list-1",
				p_name: "Cheese",
				p_quantity: 1,
				p_category: "dairy",
				p_note: "",
				p_completed: false,
			},
		);
		expect(query.single).toHaveBeenCalledTimes(1);
	});
});

describe("removeItem", () => {
	it("returns the removed ID", async () => {
		const { supabase, query } = createSupabaseMock({ data: { id: row.id } });
		expect(await removeItem(supabase, row.id)).toBe(row.id);
		expect(supabase.from).toHaveBeenCalledExactlyOnceWith("items");
		expect(query.delete).toHaveBeenCalledTimes(1);
		expect(query.eq).toHaveBeenCalledExactlyOnceWith("id", row.id);
		expect(query.select).toHaveBeenCalledExactlyOnceWith("id");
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
		expect(supabase.from).toHaveBeenCalledExactlyOnceWith("items");
		expect(query.update).toHaveBeenCalledExactlyOnceWith({ completed: true });
		expect(query.eq).toHaveBeenCalledExactlyOnceWith("id", row.id);
		expect(query.select).toHaveBeenCalledExactlyOnceWith(
			"id, completed, updated_at",
		);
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
		expect(supabase.from).toHaveBeenCalledExactlyOnceWith("items");
		expect(query.update).toHaveBeenCalledExactlyOnceWith({
			name: "Cheese",
			name_key: "cheese",
			quantity: 1,
			category: "dairy",
			note: "",
		});
		expect(query.eq).toHaveBeenCalledTimes(2);
		expect(query.eq).toHaveBeenCalledWith("id", row.id);
		expect(query.eq).toHaveBeenCalledWith("updated_at", row.updated_at);
		expect(query.select).toHaveBeenCalledExactlyOnceWith(
			"id, name, quantity, category, note, completed, updated_at",
		);
		expect(query.maybeSingle).toHaveBeenCalledTimes(1);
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
			expect(supabase.rpc).toHaveBeenCalledExactlyOnceWith(
				"clear_completed_items",
				{ p_list_id: "list-1" },
			);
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

describe("getShoppingList", () => {
	it("scopes reads to the household and list, orders rows and maps database fields", async () => {
		const secondRow = {
			...row,
			id: "item-2",
			name: "Milk",
			quantity: 2,
			note: null,
			completed: true,
		};
		const { supabase, query, response } = createSupabaseMock({
			data: [{ ...row, note: "For lunch" }, secondRow],
		});
		query.order.mockReturnValueOnce(query).mockResolvedValueOnce(response);

		expect(await getShoppingList(supabase, "list-1", "org-1")).toEqual([
			{ ...mappedRow, note: "For lunch" },
			{
				...mappedRow,
				id: "item-2",
				name: "Milk",
				quantity: 2,
				note: "",
				completed: true,
			},
		]);
		expect(supabase.from).toHaveBeenCalledExactlyOnceWith("items");
		expect(query.select).toHaveBeenCalledExactlyOnceWith(
			"id, name, quantity, category, note, completed, updated_at",
		);
		expect(query.eq).toHaveBeenCalledTimes(2);
		expect(query.eq).toHaveBeenCalledWith("list_id", "list-1");
		expect(query.eq).toHaveBeenCalledWith("org_id", "org-1");
		expect(query.order).toHaveBeenCalledTimes(2);
		expect(query.order).toHaveBeenNthCalledWith(1, "category", {
			ascending: true,
		});
		expect(query.order).toHaveBeenNthCalledWith(2, "name", {
			ascending: true,
		});
	});

	it("returns an empty collection when no items exist", async () => {
		const { supabase, query, response } = createSupabaseMock({ data: [] });
		query.order.mockReturnValueOnce(query).mockResolvedValueOnce(response);
		expect(await getShoppingList(supabase, "list-1", "org-1")).toEqual([]);
	});

	it("preserves database read errors", async () => {
		const { supabase, query, response } = createSupabaseMock({
			error: unexpected,
		});
		query.order.mockReturnValueOnce(query).mockResolvedValueOnce(response);
		await expect(getShoppingList(supabase, "list-1", "org-1")).rejects.toBe(
			unexpected,
		);
	});

	it.each([
		["list-1", null, "Organization ID is required."],
		[null, "org-1", "List ID is required."],
	])("rejects missing read scope (%s, %s)", async (listId, orgId, message) => {
		const { supabase } = createSupabaseMock();
		await expect(getShoppingList(supabase, listId, orgId)).rejects.toThrow(
			message,
		);
		expect(supabase.from).not.toHaveBeenCalled();
	});
});

describe("missing mutation identifiers", () => {
	it.each([
		[
			"add without organization",
			(client) => addItem(client, null, "list-1", item),
			"Organization ID is required.",
		],
		[
			"add without list",
			(client) => addItem(client, "org-1", null, item),
			"List ID is required.",
		],
		[
			"remove without item",
			(client) => removeItem(client, null),
			"Item ID is required.",
		],
		[
			"status without item",
			(client) => updateItemStatus(client, null, true),
			"Item ID is required.",
		],
		[
			"clear without list",
			(client) => clearShoppingList(client, null),
			"List ID is required.",
		],
		[
			"clear completed without list",
			(client) => clearCompletedItems(client, null),
			"List ID is required.",
		],
		[
			"quantity without item",
			(client) => changeItemQuantity(client, null, 1),
			"Item ID is required.",
		],
		[
			"edit without item",
			(client) => updateItem(client, null, item, row.updated_at),
			"Item ID is required.",
		],
	])(
		"rejects %s before contacting Supabase",
		async (_label, action, message) => {
			const { supabase } = createSupabaseMock();
			await expect(action(supabase)).rejects.toThrow(message);
			expect(supabase.from).not.toHaveBeenCalled();
			expect(supabase.rpc).not.toHaveBeenCalled();
		},
	);

	it.each([0, 2, -2, "1"])(
		"rejects invalid quantity delta %s",
		async (delta) => {
			const { supabase } = createSupabaseMock();
			await expect(changeItemQuantity(supabase, row.id, delta)).rejects.toThrow(
				"Quantity change must be -1 or 1.",
			);
			expect(supabase.rpc).not.toHaveBeenCalled();
		},
	);
});

describe("bulk deletion query contracts", () => {
	it("deletes only from the requested list and returns removed IDs", async () => {
		const { supabase, query, response } = createSupabaseMock({
			data: [{ id: "item-1" }, { id: "item-2" }],
		});
		query.select.mockResolvedValueOnce(response);
		expect(await clearShoppingList(supabase, "list-1")).toEqual([
			"item-1",
			"item-2",
		]);
		expect(supabase.from).toHaveBeenCalledExactlyOnceWith("items");
		expect(query.delete).toHaveBeenCalledTimes(1);
		expect(query.eq).toHaveBeenCalledExactlyOnceWith("list_id", "list-1");
		expect(query.select).toHaveBeenCalledExactlyOnceWith("id");
	});

	it("preserves a bulk delete error", async () => {
		const { supabase, query, response } = createSupabaseMock({
			error: unexpected,
		});
		query.select.mockResolvedValueOnce(response);
		await expect(clearShoppingList(supabase, "list-1")).rejects.toBe(
			unexpected,
		);
	});

	it("rejects a null bulk deletion result rather than claiming success", async () => {
		const { supabase, query, response } = createSupabaseMock();
		query.select.mockResolvedValueOnce(response);
		await expect(clearShoppingList(supabase, "list-1")).rejects.toThrow(
			"No items were removed. Refresh your shopping list and try again.",
		);
	});

	it("defaults a null completed-item count to zero", async () => {
		const { supabase, response } = createSupabaseMock();
		supabase.rpc.mockResolvedValueOnce(response);
		expect(await clearCompletedItems(supabase, "list-1")).toBe(0);
	});

	it("preserves a completed-item deletion error", async () => {
		const { supabase, response } = createSupabaseMock({ error: unexpected });
		supabase.rpc.mockResolvedValueOnce(response);
		await expect(clearCompletedItems(supabase, "list-1")).rejects.toBe(
			unexpected,
		);
	});
});
