import { isValidItemCategory, normalizeItemNameKey } from "./itemCategory";

export function normalizeItemFields(item) {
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
