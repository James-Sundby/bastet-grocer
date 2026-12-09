import { auth } from "@clerk/nextjs/server";

import { createServerSupabaseClient } from "@/app/_lib/supabaseServer";
import { getLists } from "@/app/_services/list-service";
import { getQuickAddItems } from "@/app/_services/quick-add-service";
import HouseholdRequired from "@/app/components/molecules/householdRequired";
import PageLoadAlert from "@/app/components/molecules/pageLoadAlert";
import GroceryPageShell from "@/app/components/templates/groceryPageShell";

import QuickAddClient from "./quickAddClient";

export default async function QuickAddData() {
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
		return redirectToSignIn();
	}

	const supabase = createServerSupabaseClient(token);

	try {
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
	} catch {
		return (
			<GroceryPageShell>
				<PageLoadAlert
					title="Couldn't load your quick adds"
					message="Refresh the page and try again."
				/>
			</GroceryPageShell>
		);
	}
}
