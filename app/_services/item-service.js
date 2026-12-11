import { normalizeItemFields } from "../_utils/itemValidation";

export function mapItemRow(row) {
	return {
		id: row.id,
		name: row.name,
		quantity: row.quantity,
		category: row.category,
		note: row.note ?? "",
		completed: row.completed,
		updatedAt: row.updated_at,
	};
}

function throwFriendlyDuplicateError(error) {
	if (error?.code === "23505") {
		throw new Error(
			"An item with that name is already on your shopping list. Choose a different name or update the existing item.",
			{ cause: error },
		);
	}

	throw error;
}

export async function getShoppingList(supabase, listId, orgId) {
	if (!orgId) {
		throw new Error("Organization ID is required.");
	}

	if (!listId) {
		throw new Error("List ID is required.");
	}

	const { data, error } = await supabase
		.from("items")
		.select("id, name, quantity, category, note, completed, updated_at")
		.eq("list_id", listId)
		.eq("org_id", orgId)
		.order("category", { ascending: true })
		.order("name", { ascending: true });

	if (error) {
		throw error;
	}

	return data.map(mapItemRow);
}

export async function addItem(supabase, orgId, listId, item) {
	if (!orgId) {
		throw new Error("Organization ID is required.");
	}

	if (!listId) {
		throw new Error("List ID is required.");
	}

	const normalizedItem = normalizeItemFields(item);
	const completed = item.completed === undefined ? false : item.completed;
	if (typeof completed !== "boolean") {
		throw new Error("Invalid item completion status.");
	}

	const { data, error } = await supabase
		.rpc("add_or_increment_item", {
			p_list_id: listId,
			p_name: normalizedItem.name,
			p_quantity: normalizedItem.quantity,
			p_category: normalizedItem.category,
			p_note: normalizedItem.note,
			p_completed: completed,
		})
		.single();

	if (error) {
		throw error;
	}

	return mapItemRow(data);
}

export async function removeItem(supabase, itemId) {
	if (!itemId) {
		throw new Error("Item ID is required.");
	}

	const { data, error } = await supabase
		.from("items")
		.delete()
		.eq("id", itemId)
		.select("id")
		.maybeSingle();

	if (error) {
		throw error;
	}

	if (!data) {
		throw new Error(
			"This item is no longer available or cannot be removed. Refresh your shopping list and try again.",
		);
	}

	return data.id;
}

export async function updateItemStatus(supabase, itemId, completed) {
	if (!itemId) {
		throw new Error("Item ID is required.");
	}
	if (typeof completed !== "boolean") {
		throw new Error("Invalid item completion status.");
	}

	const { data, error } = await supabase
		.from("items")
		.update({
			completed,
		})
		.eq("id", itemId)
		.select("id, completed, updated_at")
		.maybeSingle();

	if (error) {
		throw error;
	}

	if (!data) {
		throw new Error(
			"This item is no longer available or cannot be updated. Refresh your shopping list and try again.",
		);
	}

	return {
		id: data.id,
		completed: data.completed,
		updatedAt: data.updated_at,
	};
}

export async function clearShoppingList(supabase, listId) {
	if (!listId) {
		throw new Error("List ID is required.");
	}

	const { data, error } = await supabase
		.from("items")
		.delete()
		.eq("list_id", listId)
		.select("id");

	if (error) {
		throw error;
	}

	if (!data?.length) {
		throw new Error(
			"No items were removed. Refresh your shopping list and try again.",
		);
	}

	return data.map((row) => row.id);
}

export async function clearCompletedItems(supabase, listId) {
	if (!listId) {
		throw new Error("List ID is required.");
	}

	const { data, error } = await supabase.rpc("clear_completed_items", {
		p_list_id: listId,
	});

	if (error) {
		throw error;
	}

	return data ?? 0;
}

export async function changeItemQuantity(supabase, itemId, delta) {
	if (delta !== 1 && delta !== -1) {
		throw new Error("Quantity change must be -1 or 1.");
	}

	if (!itemId) {
		throw new Error("Item ID is required.");
	}

	const { data, error } = await supabase
		.rpc("change_item_quantity", {
			p_item_id: itemId,
			p_delta: delta,
		})
		.single();

	if (error) {
		if (
			error.code === "P0001" &&
			error.message === "Item not found or quantity must stay between 1 and 99."
		) {
			throw new Error(
				"The item may be unavailable or the new quantity would be outside 1–99. Refresh your shopping list and try again.",
				{ cause: error },
			);
		}

		throw error;
	}

	return {
		id: data.id,
		quantity: data.quantity,
		updatedAt: data.updated_at,
	};
}

export async function updateItem(supabase, itemId, item, expectedUpdatedAt) {
	if (!itemId) {
		throw new Error("Item ID is required.");
	}

	if (!expectedUpdatedAt) {
		throw new Error(
			"This item is out of date. Refresh your shopping list and reopen the editor.",
		);
	}

	const normalizedItem = normalizeItemFields(item);

	const { data, error } = await supabase
		.from("items")
		.update({
			name: normalizedItem.name,
			name_key: normalizedItem.name_key,
			quantity: normalizedItem.quantity,
			category: normalizedItem.category,
			note: normalizedItem.note,
		})
		.eq("id", itemId)
		.eq("updated_at", expectedUpdatedAt)
		.select("id, name, quantity, category, note, completed, updated_at")
		.maybeSingle();

	if (error) {
		throwFriendlyDuplicateError(error);
	}

	if (!data) {
		throw new Error(
			"This item may have changed or become unavailable. Refresh your shopping list and reopen the editor.",
		);
	}

	return mapItemRow(data);
}
