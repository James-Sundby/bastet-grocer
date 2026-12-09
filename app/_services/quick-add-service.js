import {
	isValidItemCategory,
	normalizeItemNameKey,
} from "../_utils/itemCategory";
import { mapItemRow } from "./item-service";

function normalizeQuickAddItem(item) {
	const name = item.name?.trim();

	if (!name) {
		throw new Error("Item name is required.");
	}

	if (name.length > 50) {
		throw new Error("Item name must be 50 characters or less.");
	}

	const note = item.note?.trim() ?? "";

	if (note.length > 120) {
		throw new Error("Note must be 120 characters or less.");
	}

	const quantity = Number(item.quantity);

	if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
		throw new Error("Quantity must be a whole number between 1 and 99.");
	}

	const category = item.category?.trim().toLowerCase();

	if (!category) {
		throw new Error("Category is required.");
	}

	if (!isValidItemCategory(category)) {
		throw new Error("Invalid category.");
	}

	return {
		name,
		name_key: normalizeItemNameKey(name),
		quantity,
		category,
		note,
	};
}

function mapQuickAddRow(row) {
	return {
		id: row.id,
		name: row.name,
		quantity: row.quantity,
		category: row.category,
		note: row.note ?? "",
	};
}

function throwFriendlyDuplicateError(error) {
	if (error?.code === "23505") {
		throw new Error("That item is already in your quick adds.");
	}

	throw error;
}

export async function getQuickAddItems(supabase) {
	const { data, error } = await supabase
		.from("quick_add_items")
		.select("id, name, quantity, category, note")
		.order("category", { ascending: true })
		.order("name", { ascending: true });

	if (error) {
		throw error;
	}

	return data.map(mapQuickAddRow);
}

export async function addQuickAddItem(supabase, item) {
	const normalizedItem = normalizeQuickAddItem(item);

	const { data, error } = await supabase
		.rpc("add_or_increment_quick_add_item", {
			p_name: normalizedItem.name,
			p_quantity: normalizedItem.quantity,
			p_category: normalizedItem.category,
			p_note: normalizedItem.note,
		})
		.single();

	if (error) {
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
		.single();

	if (error) {
		throw error;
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
		throw error;
	}

	return { id: data.id, quantity: data.quantity };
}

export async function updateQuickAddItem(supabase, itemId, item) {
	if (!itemId) {
		throw new Error("Item ID is required.");
	}

	const normalizedItem = normalizeQuickAddItem(item);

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
		.select("id, name, quantity, category, note")
		.single();

	if (error) {
		throwFriendlyDuplicateError(error);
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
