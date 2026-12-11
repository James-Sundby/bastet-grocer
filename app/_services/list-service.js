import { normalizeListTitle } from "../_utils/listValidation";

const LIST_COLUMNS = "id, title, created_at, updated_at";

function mapListRow(row) {
	return {
		id: row.id,
		title: row.title,
		createdAt: row.created_at,
		updatedAt: row.updated_at,
	};
}

export async function getLists(supabase, orgId) {
	if (!orgId) {
		throw new Error("Organization ID is required.");
	}

	const { data, error } = await supabase
		.from("lists")
		.select(LIST_COLUMNS)
		.eq("org_id", orgId)
		.order("created_at", { ascending: true });

	if (error) {
		throw error;
	}

	return data.map(mapListRow);
}

export async function createList(supabase, orgId, title = "Shopping List") {
	if (!orgId) {
		throw new Error("Organization ID is required.");
	}

	const cleanTitle = normalizeListTitle(title);

	const { data, error } = await supabase
		.from("lists")
		.insert({
			org_id: orgId,
			title: cleanTitle,
		})
		.select(LIST_COLUMNS)
		.single();

	if (error) {
		throw error;
	}

	return mapListRow(data);
}

export async function renameList(supabase, listId, title) {
	if (!listId) {
		throw new Error("List ID is required.");
	}

	const cleanTitle = normalizeListTitle(title);

	const { data, error } = await supabase
		.from("lists")
		.update({
			title: cleanTitle,
		})
		.eq("id", listId)
		.select(LIST_COLUMNS)
		.maybeSingle();

	if (error) {
		throw error;
	}

	if (!data) {
		throw new Error(
			"This shopping list is no longer available or cannot be renamed. Refresh your lists and try again.",
		);
	}

	return mapListRow(data);
}

export async function deleteList(supabase, listId) {
	if (!listId) {
		throw new Error("List ID is required.");
	}

	const { data, error } = await supabase.rpc("delete_grocery_list", {
		p_list_id: listId,
	});

	if (error) {
		throw error;
	}

	if (!data) {
		throw new Error("Shopping list could not be deleted.");
	}

	return data;
}

export async function ensureDefaultList(supabase) {
	const { data, error } = await supabase.rpc("ensure_default_list").single();

	if (error) {
		throw error;
	}

	return mapListRow(data);
}

// Only initialize from an active client collection, not a server GET or
// prefetch. The existing RPC serializes first-list creation per household.
export async function loadHouseholdLists(supabase, orgId, isCurrent) {
	let lists = await getLists(supabase, orgId);
	if (!isCurrent()) return lists;

	if (!lists.length) {
		await ensureDefaultList(supabase);
		if (!isCurrent()) return lists;
		lists = await getLists(supabase, orgId);
	}

	if (!lists.length) {
		throw new Error("No household shopping lists are available.");
	}

	return lists;
}
