import { normalizeItemFields } from "./itemValidation";

export function createItemDraft(item = null) {
	return {
		name: item?.name ?? "",
		quantity: item?.quantity ?? 1,
		categoryOverride: item?.category ?? null,
		note: item?.note ?? "",
	};
}

export function resolveDraftCategory(
	draft,
	suggestCategory,
	isEditing = false,
) {
	const suggestion =
		!isEditing && typeof draft.name === "string" && draft.name.trim()
			? (suggestCategory?.(draft.name) ?? null)
			: null;
	const automaticCategory = suggestion?.category ?? "other";

	return {
		category: draft.categoryOverride ?? automaticCategory,
		automaticCategory,
		suggestion,
		isAutomatic: !isEditing && draft.categoryOverride === null,
	};
}

export function getItemFormValue(draft, category) {
	try {
		const {
			name,
			quantity,
			note,
			category: normalizedCategory,
		} = normalizeItemFields({ ...draft, category });

		return { name, quantity, category: normalizedCategory, note };
	} catch {
		return null;
	}
}

export function resetSubmittedDraft(current, submitted) {
	return current === submitted ? createItemDraft() : current;
}
