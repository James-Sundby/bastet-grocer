import { auth } from "@clerk/nextjs/server";
import { connection } from "next/server";

import { createServerSupabaseClient } from "@/app/_lib/supabaseServer";
import { getShoppingList } from "@/app/_services/item-service";
import { getLists } from "@/app/_services/list-service";
import { resolveActiveList } from "@/app/_utils/listSelection";
import { logError } from "@/app/_utils/logger";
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
	// Authenticated database queries must run at request time.
	await connection();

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
		logError(
			"shoppingList.initialLoad",
			new Error("Supabase access token is required."),
		);
		return (
			<GroceryPageShell>
				<PageLoadAlert
					title="Couldn't connect to your household"
					message="Your session token is unavailable. Please try again."
				/>
			</GroceryPageShell>
		);
	}

	try {
		// Temporary local troubleshooting only.
		// throw new Error("Simulated page loading failure.");

		const supabase = createServerSupabaseClient(token);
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
		logError("shoppingList.initialLoad", error);
		return (
			<GroceryPageShell>
				<PageLoadAlert
					title="Couldn't load your shopping list"
					message="We couldn't load your data. Please try again."
				/>
			</GroceryPageShell>
		);
	}
}
