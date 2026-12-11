"use client";

import { useRef, useState } from "react";
import {
	createItemDraft,
	getItemFormValue,
	resetSubmittedDraft,
	resolveDraftCategory,
} from "@/app/_utils/itemForm";
import { logError } from "@/app/_utils/logger";
import { ITEM_LIMITS } from "@/app/constants/limits";

export function useItemForm({
	item = null,
	suggestCategory,
	rememberCategoryPreference,
}) {
	const [draft, setDraft] = useState(() => createItemDraft(item));
	const [expectedUpdatedAt] = useState(() => item?.updatedAt ?? null);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const submittingRef = useRef(false);
	const isEditing = Boolean(item);
	const selection = resolveDraftCategory(draft, suggestCategory, isEditing);
	const { category, isAutomatic } = selection;
	const canSubmit = Boolean(getItemFormValue(draft, category));

	const updateDraft = (field, value) => {
		setDraft((current) => ({ ...current, [field]: value }));
	};

	const changeQuantity = (delta) => {
		setDraft((current) => ({
			...current,
			quantity: Math.min(
				ITEM_LIMITS.maxQuantity,
				Math.max(
					ITEM_LIMITS.minQuantity,
					Number(current.quantity || ITEM_LIMITS.minQuantity) + delta,
				),
			),
		}));
	};

	const submit = async (saveItem) => {
		if (submittingRef.current) return false;

		const submittedDraft = draft;
		const value = getItemFormValue(submittedDraft, category);
		if (!value) return false;

		submittingRef.current = true;
		setIsSubmitting(true);

		try {
			const succeeded = await saveItem(value, expectedUpdatedAt);
			if (!succeeded) return false;

			if (!isEditing) {
				setDraft((current) => resetSubmittedDraft(current, submittedDraft));
				if (!isAutomatic) {
					void Promise.resolve()
						.then(() =>
							rememberCategoryPreference?.({
								name: value.name,
								category: value.category,
								wasManuallySelected: true,
							}),
						)
						.catch((error) => {
							logError("itemForm.rememberCategory", error);
						});
				}
			}

			return true;
		} catch (error) {
			logError("itemForm.submit", error);
			return false;
		} finally {
			submittingRef.current = false;
			setIsSubmitting(false);
		}
	};

	return {
		draft,
		...selection,
		updateDraft,
		changeQuantity,
		canSubmit,
		isSubmitting,
		submit,
	};
}
