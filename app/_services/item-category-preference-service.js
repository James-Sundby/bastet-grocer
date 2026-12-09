import {
	isValidItemCategory,
	normalizeItemNameKey,
} from "@/app/_utils/itemCategory";

import { ITEM_LIMITS } from "@/app/constants/limits";

function mapPreferenceRow(row) {
	return {
		nameKey: row.name_key,
		category: row.category,
		updatedAt: row.updated_at,
	};
}

export async function getItemCategoryPreferences(supabase, orgId) {
	if (!orgId) {
		throw new Error("Organization ID is required.");
	}

	const { data, error } = await supabase
		.from("item_category_preferences")
		.select("name_key, category, updated_at")
		.eq("org_id", orgId)
		.order("name_key", { ascending: true });

	if (error) {
		throw error;
	}

	return data.map(mapPreferenceRow);
}

export async function upsertItemCategoryPreference(
	supabase,
	orgId,
	name,
	category,
) {
	if (!orgId) {
		throw new Error("Organization ID is required.");
	}

	const nameKey = normalizeItemNameKey(name);

	if (!nameKey || nameKey.length > ITEM_LIMITS.nameMaxLength) {
		throw new Error("Item name must be between 1 and 50 characters.");
	}

	if (!isValidItemCategory(category)) {
		throw new Error("Invalid category.");
	}

	const { data, error } = await supabase
		.from("item_category_preferences")
		.upsert(
			{
				org_id: orgId,
				name_key: nameKey,
				category,
			},
			{
				onConflict: "org_id,name_key",
			},
		)
		.select("name_key, category, updated_at")
		.single();

	if (error) {
		throw error;
	}

	return mapPreferenceRow(data);
}
