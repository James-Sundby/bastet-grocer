import { auth } from "@clerk/nextjs/server";
import { connection } from "next/server";

import { createServerSupabaseClient } from "@/app/_lib/supabaseServer";
import { getLists } from "@/app/_services/list-service";
import { getQuickAddItems } from "@/app/_services/quick-add-service";
import { logError } from "@/app/_utils/logger";
import PageLoadAlert from "@/app/components/molecules/pageLoadAlert";
import GroceryPageShell from "@/app/components/templates/groceryPageShell";
import HouseholdRequired from "@/app/components/views/householdSetup";

import QuickAddClient from "./quickAddClient";

export default async function QuickAddData() {
	// Authenticated database queries must run at request time.
	await connection();

	const { isAuthenticated, orgId, userId, getToken, redirectToSignIn } =
		await auth();

	if (!isAuthenticated || !userId) {
		return redirectToSignIn();
	}

	if (!orgId) {
		return (
			<HouseholdRequired
				toasts={[]}
				afterCreateOrganizationUrl="/quick-add"
				afterSelectOrganizationUrl="/quick-add"
			/>
		);
	}

	const token = await getToken();

	if (!token) {
		logError(
			"quickAdd.initialLoad",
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
		// // Temporary local troubleshooting only.
		// throw new Error("Simulated page loading failure.");

		const supabase = createServerSupabaseClient(token);
		const [lists, quickAdds] = await Promise.all([
			getLists(supabase, orgId),
			getQuickAddItems(supabase, userId),
		]);

		return (
			<QuickAddClient
				key={`${orgId}:${userId}`}
				orgId={orgId}
				userId={userId}
				initialLists={lists}
				initialQuickAdds={quickAdds}
			/>
		);
	} catch (error) {
		logError("quickAdd.initialLoad", error);
		return (
			<GroceryPageShell>
				<PageLoadAlert
					title="Couldn't load your quick adds"
					message="We couldn't load your data. Please try again."
				/>
			</GroceryPageShell>
		);
	}
}
