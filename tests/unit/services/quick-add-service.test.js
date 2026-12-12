import { describe, expect, it } from "vitest";
import {
	addQuickAddItem,
	addQuickAddToShoppingList,
	changeQuickAddQuantity,
	getQuickAddItems,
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
		expect(supabase.from).toHaveBeenCalledExactlyOnceWith("quick_add_items");
		expect(query.delete).toHaveBeenCalledTimes(1);
		expect(query.eq).toHaveBeenCalledExactlyOnceWith("id", row.id);
		expect(query.select).toHaveBeenCalledExactlyOnceWith("id");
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
		expect(supabase.from).toHaveBeenCalledExactlyOnceWith("quick_add_items");
		expect(query.update).toHaveBeenCalledExactlyOnceWith({
			...item,
			name_key: "cheese",
		});
		expect(query.eq).toHaveBeenCalledTimes(2);
		expect(query.eq).toHaveBeenCalledWith("id", row.id);
		expect(query.eq).toHaveBeenCalledWith("updated_at", row.updated_at);
		expect(query.select).toHaveBeenCalledExactlyOnceWith(
			"id, name, quantity, category, note, updated_at",
		);
		expect(query.maybeSingle).toHaveBeenCalledTimes(1);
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

const columns = "id, name, quantity, category, note, updated_at";
const mappedRow = { ...item, id: row.id, updatedAt: row.updated_at };

describe("getQuickAddItems", () => {
	it("scopes reads to the user and maps nullable fields", async () => {
		const second = {
			...row,
			id: "quick-2",
			name: "Milk",
			note: null,
			updated_at: null,
		};
		const { supabase, query, response } = createSupabaseMock({
			data: [{ ...row, note: "For lunch" }, second],
		});
		query.order.mockReturnValueOnce(query).mockResolvedValueOnce(response);
		expect(await getQuickAddItems(supabase, "user-1")).toEqual([
			{ ...mappedRow, note: "For lunch" },
			{ ...mappedRow, id: "quick-2", name: "Milk", note: "", updatedAt: null },
		]);
		expect(supabase.from).toHaveBeenCalledExactlyOnceWith("quick_add_items");
		expect(query.select).toHaveBeenCalledExactlyOnceWith(columns);
		expect(query.eq).toHaveBeenCalledExactlyOnceWith("user_id", "user-1");
		expect(query.order).toHaveBeenCalledTimes(2);
		expect(query.order).toHaveBeenNthCalledWith(1, "category", {
			ascending: true,
		});
		expect(query.order).toHaveBeenNthCalledWith(2, "name", { ascending: true });
	});

	it("returns an empty collection", async () => {
		const { supabase, query, response } = createSupabaseMock({ data: [] });
		query.order.mockReturnValueOnce(query).mockResolvedValueOnce(response);
		expect(await getQuickAddItems(supabase, "user-1")).toEqual([]);
	});

	it("preserves a database read error", async () => {
		const { supabase, query, response } = createSupabaseMock({
			error: unexpected,
		});
		query.order.mockReturnValueOnce(query).mockResolvedValueOnce(response);
		await expect(getQuickAddItems(supabase, "user-1")).rejects.toBe(unexpected);
	});

	it("requires a user ID before querying", async () => {
		const { supabase } = createSupabaseMock();
		await expect(getQuickAddItems(supabase, null)).rejects.toThrow(
			"User ID is required.",
		);
		expect(supabase.from).not.toHaveBeenCalled();
	});
});

describe("Quick Add RPC and mutation contracts", () => {
	it("normalizes the add payload before invoking the RPC", async () => {
		const { supabase, query } = createSupabaseMock({
			data: { ...row, action: "created" },
		});
		expect(
			await addQuickAddItem(supabase, {
				name: " Cheese ",
				quantity: " 01 ",
				category: " DAIRY ",
				note: null,
			}),
		).toEqual({ ...mappedRow, action: "created" });
		expect(supabase.rpc).toHaveBeenCalledExactlyOnceWith(
			"add_or_increment_quick_add_item",
			{
				p_name: "Cheese",
				p_quantity: 1,
				p_category: "dairy",
				p_note: "",
			},
		);
		expect(query.single).toHaveBeenCalledTimes(1);
	});

	it("translates a duplicate error from the add RPC", async () => {
		const error = { code: "23505", message: "Private constraint details" };
		const { supabase } = createSupabaseMock({ error });
		await expect(addQuickAddItem(supabase, item)).rejects.toMatchObject({
			message: duplicateMessage,
			cause: error,
		});
	});

	it("normalizes the edit payload without writing protected fields", async () => {
		const { supabase, query } = createSupabaseMock({
			data: { ...row, note: "For lunch" },
		});
		expect(
			await updateQuickAddItem(
				supabase,
				row.id,
				{
					...item,
					name: " Cheese ",
					quantity: "01",
					category: " DAIRY ",
					note: " For lunch ",
					user_id: "other",
					created_at: "ignored",
				},
				row.updated_at,
			),
		).toEqual({ ...mappedRow, note: "For lunch" });
		expect(query.update).toHaveBeenCalledExactlyOnceWith({
			name: "Cheese",
			name_key: "cheese",
			quantity: 1,
			category: "dairy",
			note: "For lunch",
		});
	});

	it("sends the selected Quick Add to the specified list and maps the returned grocery item", async () => {
		const { supabase, query } = createSupabaseMock({
			data: {
				...row,
				id: "shopping-item-1",
				quantity: 4,
				completed: false,
				note: null,
			},
		});
		expect(await addQuickAddToShoppingList(supabase, row.id, "list-2")).toEqual(
			{ ...mappedRow, id: "shopping-item-1", quantity: 4, completed: false },
		);
		expect(supabase.rpc).toHaveBeenCalledExactlyOnceWith(
			"add_quick_add_to_list",
			{ p_quick_add_id: row.id, p_list_id: "list-2" },
		);
		expect(query.single).toHaveBeenCalledTimes(1);
		expect(supabase.from).not.toHaveBeenCalled();
	});

	it("passes a decrement to the quantity RPC", async () => {
		const { supabase, query } = createSupabaseMock({
			data: { id: row.id, quantity: 1 },
		});
		expect(await changeQuickAddQuantity(supabase, row.id, -1)).toEqual({
			id: row.id,
			quantity: 1,
		});
		expect(supabase.rpc).toHaveBeenCalledExactlyOnceWith(
			"change_quick_add_quantity",
			{ p_item_id: row.id, p_delta: -1 },
		);
		expect(query.single).toHaveBeenCalledTimes(1);
	});

	it("does not translate a matching legacy message with an unrelated SQLSTATE", async () => {
		const error = { ...quantityError, code: "42501" };
		const { supabase } = createSupabaseMock({ error });
		await expect(changeQuickAddQuantity(supabase, row.id, 1)).rejects.toBe(
			error,
		);
	});

	it("does not translate a different P0001 quantity error", async () => {
		const error = { code: "P0001", message: "Other database rule" };
		const { supabase } = createSupabaseMock({ error });
		await expect(changeQuickAddQuantity(supabase, row.id, 1)).rejects.toBe(
			error,
		);
	});
});

describe("missing Quick Add mutation identifiers", () => {
	it.each([
		[
			"remove",
			(client) => removeQuickAddItem(client, null),
			"Item ID is required.",
		],
		[
			"quantity",
			(client) => changeQuickAddQuantity(client, null, 1),
			"Item ID is required.",
		],
		[
			"edit",
			(client) => updateQuickAddItem(client, null, item, row.updated_at),
			"Item ID is required.",
		],
		[
			"transfer without Quick Add",
			(client) => addQuickAddToShoppingList(client, null, "list-1"),
			"Quick add ID is required.",
		],
		[
			"transfer without list",
			(client) => addQuickAddToShoppingList(client, row.id, null),
			"List ID is required.",
		],
	])(
		"rejects %s before contacting the database",
		async (_label, operation, message) => {
			const { supabase } = createSupabaseMock();
			await expect(operation(supabase)).rejects.toThrow(message);
			expect(supabase.from).not.toHaveBeenCalled();
			expect(supabase.rpc).not.toHaveBeenCalled();
		},
	);

	it.each([0, 2, -2, "1"])("rejects invalid delta %s", async (delta) => {
		const { supabase } = createSupabaseMock();
		await expect(
			changeQuickAddQuantity(supabase, row.id, delta),
		).rejects.toThrow("Quantity change must be -1 or 1.");
		expect(supabase.rpc).not.toHaveBeenCalled();
	});
});
