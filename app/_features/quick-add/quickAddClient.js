"use client";

import { useState } from "react";
import { useActiveGroceryList } from "@/app/_hooks/useActiveGroceryList";
import { useItemCategoryPreferences } from "@/app/_hooks/useItemCategoryPreferences";
import { useQuickAddPage } from "@/app/_hooks/useQuickAddPage";
import { useSupabaseClient } from "@/app/_hooks/useSupabaseClient";
import { getHouseholdPermissions } from "@/app/_utils/householdPermissions";
import Toast from "@/app/components/atoms/toast";
import HouseholdSessionGate from "@/app/components/molecules/householdSessionGate";
import PageLoadAlert from "@/app/components/molecules/pageLoadAlert";
import SyncWarning from "@/app/components/molecules/syncWarning";
import { GroceryPageSkeleton } from "@/app/components/skeletons/groceryPageSkeleton";
import GroceryPageShell from "@/app/components/templates/groceryPageShell";
import DesktopQuickAddView from "../../components/views/desktopQuickAddView";
import MobileQuickAddView from "../../components/views/mobileQuickAddView";

export default function QuickAddClient(props) {
	return (
		<HouseholdSessionGate
			orgId={props.orgId}
			userId={props.userId}
			variant="quick-add"
		>
			{({ session, orgRole }) => (
				<QuickAddClientContent
					key={`${props.orgId}:${props.userId}:${session.id}`}
					{...props}
					session={session}
					orgRole={orgRole}
				/>
			)}
		</HouseholdSessionGate>
	);
}

function QuickAddClientContent({
	orgId,
	userId,
	orgRole,
	session,
	initialLists,
	initialQuickAdds,
}) {
	const supabase = useSupabaseClient(session, orgId);

	const permissions = getHouseholdPermissions(orgRole);

	const [toasts, setToasts] = useState([]);

	const {
		isReady: isListReady,
		hasError: hasListError,
		errorMessage: listErrorMessage,
		syncError: listSyncError,
		refresh: refreshLists,
		activeListId,
		activeList,
	} = useActiveGroceryList({
		supabase,
		orgId,
		initialLists,
		canManageLists: permissions.canManageLists,
		setToasts,
	});

	const { suggestCategory, rememberCategory: rememberCategoryPreference } =
		useItemCategoryPreferences({
			supabase,
			orgId,
			canManageCategoryPreferences: permissions.canManageCategoryPreferences,
		});

	const quickAdds = useQuickAddPage({
		supabase,
		orgId,
		userId,
		activeListId,

		activeListTitle: activeList?.title ?? null,

		initialUserId: userId,
		initialItems: initialQuickAdds,
		setToasts,
		rememberCategoryPreference,
	});

	if (hasListError || quickAdds.hasError) {
		return (
			<>
				<GroceryPageShell>
					<PageLoadAlert
						title="Couldn't load your quick adds"
						message={
							listErrorMessage ??
							quickAdds.errorMessage ??
							"Refresh the page and try again."
						}
					/>
				</GroceryPageShell>

				<Toast toasts={toasts} />
			</>
		);
	}

	if (!isListReady || !quickAdds.isReady) {
		return <GroceryPageSkeleton variant="quick-add" />;
	}

	return (
		<>
			<GroceryPageShell width="shopping" desktopMode="workspace">
				{(listSyncError || quickAdds.syncError) && (
					<SyncWarning
						onRetry={() => Promise.all([refreshLists(), quickAdds.refresh()])}
					/>
				)}
				<div className="w-full lg:hidden">
					<MobileQuickAddView
						toasts={toasts}
						activeList={activeList}
						activeListId={activeListId}
						quickAdds={quickAdds}
						suggestCategory={suggestCategory}
						rememberCategoryPreference={rememberCategoryPreference}
					/>
				</div>

				<div className="hidden min-h-0 w-full flex-1 lg:block">
					<DesktopQuickAddView
						activeList={activeList}
						activeListId={activeListId}
						quickAdds={quickAdds}
						suggestCategory={suggestCategory}
						rememberCategoryPreference={rememberCategoryPreference}
					/>
				</div>
			</GroceryPageShell>

			<Toast toasts={toasts} />
		</>
	);
}
