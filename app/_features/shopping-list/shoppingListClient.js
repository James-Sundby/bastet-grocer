"use client";

import { useState } from "react";
import { useActiveGroceryList } from "@/app/_hooks/useActiveGroceryList";
import { useItemCategoryPreferences } from "@/app/_hooks/useItemCategoryPreferences";
import { useShoppingListPage } from "@/app/_hooks/useShoppingListPage";
import { useSupabaseClient } from "@/app/_hooks/useSupabaseClient";
import { getHouseholdPermissions } from "@/app/_utils/householdPermissions";
import Toast from "@/app/components/atoms/toast";
import ConfirmationModal from "@/app/components/molecules/confirmationModal";
import HouseholdSessionGate from "@/app/components/molecules/householdSessionGate";
import PageLoadAlert from "@/app/components/molecules/pageLoadAlert";
import SyncWarning from "@/app/components/molecules/syncWarning";
import { GroceryPageSkeleton } from "@/app/components/skeletons/groceryPageSkeleton";
import GroceryPageShell from "@/app/components/templates/groceryPageShell";
import DesktopShoppingListView from "../../components/views/desktopShoppingListView";
import MobileShoppingListView from "../../components/views/mobileShoppingListView";

export default function ShoppingListClient(props) {
	return (
		<HouseholdSessionGate
			orgId={props.orgId}
			userId={props.userId}
			variant="shopping-list"
		>
			{({ session, orgRole }) => (
				<ShoppingListClientContent
					key={`${props.orgId}:${props.userId}:${session.id}`}
					{...props}
					session={session}
					orgRole={orgRole}
				/>
			)}
		</HouseholdSessionGate>
	);
}

function ShoppingListClientContent({
	orgId,
	orgRole,
	session,
	initialLists,
	initialActiveListId,
	initialItems,
}) {
	const supabase = useSupabaseClient(session, orgId);

	const permissions = getHouseholdPermissions(orgRole);

	const [toasts, setToasts] = useState([]);
	const [confirmModal, setConfirmModal] = useState(null);
	const [isConfirming, setIsConfirming] = useState(false);

	const { suggestCategory, rememberCategory: rememberCategoryPreference } =
		useItemCategoryPreferences({
			supabase,
			orgId,
			canManageCategoryPreferences: permissions.canManageCategoryPreferences,
		});

	const {
		isReady: isListReady,
		hasError: hasListError,
		errorMessage: listErrorMessage,
		syncError: listSyncError,
		refresh: refreshLists,
		lists,
		activeList,
		activeListId,
		handleSelectList,
		handleCreateList,
		handleRenameList,
		handleDeleteList,
	} = useActiveGroceryList({
		supabase,
		orgId,
		initialLists,
		setToasts,
		canManageLists: permissions.canManageLists,
	});

	const shoppingList = useShoppingListPage({
		supabase,
		orgId,
		activeListId,
		initialListId: initialActiveListId,
		initialItems,
		setToasts,
		rememberCategoryPreference,
		canDeleteItems: permissions.canDeleteItems,
	});

	if (
		confirmModal &&
		(confirmModal.listId !== activeListId || !permissions.canDeleteItems)
	) {
		setConfirmModal(null);
	}

	const listManagerProps = {
		lists,
		activeListId,
		onSelectList: handleSelectList,
		onCreateList: handleCreateList,
		onRenameList: handleRenameList,
		onDeleteList: handleDeleteList,
		canManageLists: permissions.canManageLists,
		toasts,
	};

	const requestDeleteAll = () => {
		if (!permissions.canDeleteItems || !activeList || isConfirming) return;

		setConfirmModal({
			type: "delete-all",
			listId: activeListId,
			title: "Delete all items?",
			message: `This will remove every item from ${activeList.title}.`,
			confirmLabel: "Delete All",
		});
	};

	const requestClearCompleted = () => {
		if (!permissions.canDeleteItems || !activeList || isConfirming) return;

		setConfirmModal({
			type: "clear-completed",
			listId: activeListId,
			title: "Clear checked items?",
			message: `This will remove the ${shoppingList.completedCount} checked item${
				shoppingList.completedCount === 1 ? "" : "s"
			} from ${activeList.title}.`,
			confirmLabel: `Clear Item${shoppingList.completedCount === 1 ? "" : "s"}`,
		});
	};

	const handleConfirmAction = async () => {
		if (
			!confirmModal ||
			!permissions.canDeleteItems ||
			isConfirming ||
			confirmModal.listId !== activeListId
		) {
			return;
		}

		setIsConfirming(true);

		try {
			let succeeded = false;

			if (confirmModal.type === "delete-all") {
				succeeded = await shoppingList.handleClearShoppingList();
			}

			if (confirmModal.type === "clear-completed") {
				succeeded = await shoppingList.handleClearCompleted();
			}

			if (succeeded) {
				setConfirmModal(null);
			}
		} finally {
			setIsConfirming(false);
		}
	};

	if (hasListError || shoppingList.hasError) {
		return (
			<>
				<GroceryPageShell>
					<PageLoadAlert
						title="Couldn't load your shopping list"
						message={
							listErrorMessage ??
							shoppingList.errorMessage ??
							"Refresh the page and try again."
						}
					/>
				</GroceryPageShell>

				<Toast toasts={toasts} />
			</>
		);
	}

	if (!isListReady || !shoppingList.isReady) {
		return <GroceryPageSkeleton variant="shopping-list" />;
	}

	return (
		<>
			<GroceryPageShell width="shopping" desktopMode="workspace">
				{(listSyncError || shoppingList.syncError) && (
					<SyncWarning
						onRetry={() =>
							Promise.all([refreshLists(), shoppingList.refresh()])
						}
					/>
				)}
				<div className="w-full lg:hidden">
					<MobileShoppingListView
						key={activeListId}
						activeList={activeList}
						activeListId={activeListId}
						listManagerProps={listManagerProps}
						shoppingList={shoppingList}
						suggestCategory={suggestCategory}
						rememberCategoryPreference={rememberCategoryPreference}
						onRequestClearCompleted={requestClearCompleted}
						onRequestDeleteAll={requestDeleteAll}
						canDeleteItems={permissions.canDeleteItems}
						toasts={toasts}
					/>
				</div>

				<div className="hidden min-h-0 w-full flex-1 lg:block">
					<DesktopShoppingListView
						key={activeListId}
						activeList={activeList}
						activeListId={activeListId}
						listManagerProps={listManagerProps}
						shoppingList={shoppingList}
						suggestCategory={suggestCategory}
						rememberCategoryPreference={rememberCategoryPreference}
						onRequestClearCompleted={requestClearCompleted}
						onRequestDeleteAll={requestDeleteAll}
						canDeleteItems={permissions.canDeleteItems}
					/>
				</div>
			</GroceryPageShell>

			<ConfirmationModal
				isOpen={
					Boolean(confirmModal) &&
					confirmModal.listId === activeListId &&
					permissions.canDeleteItems
				}
				title={confirmModal?.title}
				message={confirmModal?.message}
				confirmLabel={confirmModal?.confirmLabel}
				cancelLabel="Cancel"
				onConfirm={handleConfirmAction}
				onClose={() => {
					if (!isConfirming) {
						setConfirmModal(null);
					}
				}}
				isLoading={isConfirming}
				variant="error"
				toasts={toasts}
			/>

			<Toast toasts={toasts} />
		</>
	);
}
