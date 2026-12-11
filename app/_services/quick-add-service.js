import { normalizeItemFields } from "../_utils/itemValidation";
import { mapItemRow } from "./item-service";

function mapQuickAddRow(row) {
	return {
		id: row.id,
		name: row.name,
		quantity: row.quantity,
		category: row.category,
		note: row.note ?? "",
		updatedAt: row.updated_at ?? null,
	};
}

function throwFriendlyDuplicateError(error) {
	if (error?.code === "23505") {
		throw new Error(
			"An item with that name is already in your Quick Adds. Choose a different name or update the existing item.",
			{ cause: error },
		);
	}

	throw error;
}

export async function getQuickAddItems(supabase, userId) {
	if (!userId) {
		throw new Error("User ID is required.");
	}

	const { data, error } = await supabase
		.from("quick_add_items")
		.select("id, name, quantity, category, note, updated_at")
		.eq("user_id", userId)
		.order("category", { ascending: true })
		.order("name", { ascending: true });

	if (error) {
		throw error;
	}

	return data.map(mapQuickAddRow);
}

export async function addQuickAddItem(supabase, item) {
	const normalizedItem = normalizeItemFields(item);

	const { data, error } = await supabase
		.rpc("add_or_increment_quick_add_item", {
			p_name: normalizedItem.name,
			p_quantity: normalizedItem.quantity,
			p_category: normalizedItem.category,
			p_note: normalizedItem.note,
		})
		.single();

	if (error) {
		// The submitted quantity was validated above; this RPC error now
		// indicates that incrementing an existing Quick Add would overflow.
		if (
			error.code === "P0001" &&
			error.message === "Quantity must stay between 1 and 99."
		) {
			throw new Error(
				"This item is already in your Quick Adds. Adding this quantity would exceed the maximum of 99.",
				{ cause: error },
			);
		}

		throwFriendlyDuplicateError(error);
	}

	return {
		...mapQuickAddRow(data),
		action: data.action,
	};
}

export async function removeQuickAddItem(supabase, itemId) {
	if (!itemId) {
		throw new Error("Item ID is required.");
	}

	const { data, error } = await supabase
		.from("quick_add_items")
		.delete()
		.eq("id", itemId)
		.select("id")
		.maybeSingle();

	if (error) {
		throw error;
	}

	if (!data) {
		throw new Error(
			"This Quick Add is no longer available or cannot be removed. Refresh your Quick Adds and try again.",
		);
	}

	return data.id;
}

export async function changeQuickAddQuantity(supabase, itemId, delta) {
	if (delta !== 1 && delta !== -1) {
		throw new Error("Quantity change must be -1 or 1.");
	}

	if (!itemId) {
		throw new Error("Item ID is required.");
	}

	const { data, error } = await supabase
		.rpc("change_quick_add_quantity", {
			p_item_id: itemId,
			p_delta: delta,
		})
		.single();

	if (error) {
		if (
			error.code === "P0001" &&
			error.message ===
				"Quick add not found or quantity must stay between 1 and 99."
		) {
			throw new Error(
				"The Quick Add may be unavailable or the new quantity would be outside 1–99. Refresh your Quick Adds and try again.",
				{ cause: error },
			);
		}

		throw error;
	}

	return { id: data.id, quantity: data.quantity };
}

export async function updateQuickAddItem(
	supabase,
	itemId,
	item,
	expectedUpdatedAt,
) {
	if (!itemId) {
		throw new Error("Item ID is required.");
	}

	if (!expectedUpdatedAt) {
		throw new Error(
			"This Quick Add is out of date. Refresh your Quick Adds and reopen the editor.",
		);
	}

	const normalizedItem = normalizeItemFields(item);

	const { data, error } = await supabase
		.from("quick_add_items")
		.update({
			name: normalizedItem.name,
			name_key: normalizedItem.name_key,
			quantity: normalizedItem.quantity,
			category: normalizedItem.category,
			note: normalizedItem.note,
		})
		.eq("id", itemId)
		.eq("updated_at", expectedUpdatedAt)
		.select("id, name, quantity, category, note, updated_at")
		.maybeSingle();

	if (error) {
		throwFriendlyDuplicateError(error);
	}

	if (!data) {
		throw new Error(
			"This Quick Add may have changed or become unavailable. Refresh your Quick Adds and reopen the editor.",
		);
	}

	return mapQuickAddRow(data);
}

export async function addQuickAddToShoppingList(supabase, quickAddId, listId) {
	if (!quickAddId) {
		throw new Error("Quick add ID is required.");
	}

	if (!listId) {
		throw new Error("List ID is required.");
	}

	const { data, error } = await supabase
		.rpc("add_quick_add_to_list", {
			p_quick_add_id: quickAddId,
			p_list_id: listId,
		})
		.single();

	if (error) {
		throw error;
	}

	return mapItemRow(data);
}
