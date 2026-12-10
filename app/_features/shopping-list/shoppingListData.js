import { auth } from "@clerk/nextjs/server";

import { createServerSupabaseClient } from "@/app/_lib/supabaseServer";
import { getShoppingList } from "@/app/_services/item-service";
import { getLists } from "@/app/_services/list-service";
import { resolveActiveList } from "@/app/_utils/listSelection";
import PageLoadAlert from "@/app/components/molecules/pageLoadAlert";
import GroceryPageShell from "@/app/components/templates/groceryPageShell";
import HouseholdRequired from "@/app/components/views/householdSetup.js";

import ShoppingListClient from "./shoppingListClient.js";

function getRequestedListId(value) {
	if (Array.isArray(value)) {
		return value[0] ?? null;
	}

	return value ?? null;
}

export default async function ShoppingListData({ searchParams }) {
	const { isAuthenticated, orgId, userId, getToken, redirectToSignIn } =
		await auth();

	if (!isAuthenticated || !userId) {
		return redirectToSignIn();
	}

	const resolvedSearchParams = await searchParams;

	const requestedListId = getRequestedListId(resolvedSearchParams.list);

	if (!orgId) {
		return (
			<HouseholdRequired
				toasts={[]}
				afterCreateOrganizationUrl="/shopping-list"
				afterSelectOrganizationUrl="/shopping-list"
			/>
		);
	}

	const token = await getToken();

	if (!token) {
		return redirectToSignIn();
	}

	const supabase = createServerSupabaseClient(token);

	try {
		const lists = await getLists(supabase, orgId);

		const activeList = resolveActiveList(lists, requestedListId);

		const items = activeList
			? await getShoppingList(supabase, activeList.id, orgId)
			: [];

		return (
			<ShoppingListClient
				key={`${orgId}:${userId}`}
				orgId={orgId}
				userId={userId}
				initialLists={lists}
				initialActiveListId={activeList?.id ?? null}
				initialItems={items}
			/>
		);
	} catch (error) {
		if (process.env.NODE_ENV === "development") {
			console.error("[ShoppingListData] Failed to load", {
				code: error?.code,
				message: error?.message,
			});
		}
		return (
			<GroceryPageShell>
				<PageLoadAlert
					title="Couldn't load your shopping list"
					message="Refresh the page and try again."
				/>
			</GroceryPageShell>
		);
	}
}
