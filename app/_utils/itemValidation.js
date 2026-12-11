import { ITEM_LIMITS } from "@/app/constants/limits";
import { isValidItemCategory, normalizeItemNameKey } from "./itemCategory";

export function normalizeItemFields(item) {
	if (!item || typeof item !== "object" || Array.isArray(item)) {
		throw new Error("Item details are required.");
	}

	if (item.name != null && typeof item.name !== "string") {
		throw new Error("Item name must be text.");
	}
	const name = item.name?.trim();

	if (!name) {
		throw new Error("Item name is required.");
	}

	if (name.length > ITEM_LIMITS.nameMaxLength) {
		throw new Error("Item name must be 50 characters or less.");
	}

	if (item.note != null && typeof item.note !== "string") {
		throw new Error("Note must be text.");
	}
	const note = item.note?.trim() ?? "";

	if (note.length > ITEM_LIMITS.noteMaxLength) {
		throw new Error("Note must be 120 characters or less.");
	}

	// Accept numbers and decimal digit strings only. Do not coerce arbitrary values.
	const rawQuantity = item.quantity;
	let quantity = NaN;
	if (typeof rawQuantity === "number") {
		quantity = rawQuantity;
	} else if (
		typeof rawQuantity === "string" &&
		/^[0-9]+$/.test(rawQuantity.trim())
	) {
		quantity = Number(rawQuantity.trim());
	}

	if (
		!Number.isInteger(quantity) ||
		quantity < ITEM_LIMITS.minQuantity ||
		quantity > ITEM_LIMITS.maxQuantity
	) {
		throw new Error("Quantity must be a whole number between 1 and 99.");
	}

	if (item.category != null && typeof item.category !== "string") {
		throw new Error("Invalid category.");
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
