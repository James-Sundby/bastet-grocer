import { ITEM_LIMITS } from "@/app/constants/limits";
import { isValidItemCategory, normalizeItemNameKey } from "./itemCategory";

export function normalizeItemFields(item) {
	const name = item.name?.trim();

	if (!name) {
		throw new Error("Item name is required.");
	}

	if (name.length > ITEM_LIMITS.nameMaxLength) {
		throw new Error("Item name must be 50 characters or less.");
	}

	const note = item.note?.trim() ?? "";

	if (note.length > ITEM_LIMITS.noteMaxLength) {
		throw new Error("Note must be 120 characters or less.");
	}

	const quantity = Number(item.quantity);

	if (
		!Number.isInteger(quantity) ||
		quantity < ITEM_LIMITS.minQuantity ||
		quantity > ITEM_LIMITS.maxQuantity
	) {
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
