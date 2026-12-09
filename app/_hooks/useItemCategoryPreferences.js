"use client";

import { useCallback, useMemo } from "react";
import {
	getItemCategoryPreferences,
	upsertItemCategoryPreference,
} from "@/app/_services/item-category-preference-service";
import {
	getItemCategorySuggestion,
	isValidItemCategory,
} from "@/app/_utils/itemCategory";
import { useSyncedCollection } from "./useSyncedCollection";

export function useItemCategoryPreferences({
	supabase,
	orgId,
	canManageCategoryPreferences = false,
}) {
	const loadRows = useCallback(
		() => getItemCategoryPreferences(supabase, orgId),
		[supabase, orgId],
	);
	const {
		rows: preferences,
		status,
		getSession,
	} = useSyncedCollection({
		supabase,
		queryKey: orgId ?? null,
		loadRows,
		loadErrorMessage: "Couldn't load household category preferences.",
		pollInterval: 60000,
	});

	const preferenceMap = useMemo(
		() =>
			new Map(
				preferences.map((preference) => [
					preference.nameKey,
					preference.category,
				]),
			),
		[preferences],
	);

	const suggestCategory = useCallback(
		(name) => getItemCategorySuggestion(name, preferenceMap),
		[preferenceMap],
	);

	const rememberCategory = useCallback(
		async ({ name, category, wasManuallySelected = false, force = false }) => {
			if (
				!canManageCategoryPreferences ||
				!orgId ||
				!name?.trim() ||
				!isValidItemCategory(category)
			)
				return false;
			if (!wasManuallySelected && !force) return false;

			const existingSuggestion = getItemCategorySuggestion(name, preferenceMap);
			if (existingSuggestion.category === category) return false;

			const sync = getSession();
			if (!sync) return false;

			try {
				await sync.mutate(() =>
					upsertItemCategoryPreference(supabase, orgId, name, category),
				);
				return sync.isCurrent();
			} catch {
				return false;
			}
		},
		[supabase, orgId, preferenceMap, canManageCategoryPreferences, getSession],
	);

	return { status, suggestCategory, rememberCategory };
}
