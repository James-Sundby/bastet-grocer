"use client";

import { useCallback } from "react";
import {
	addQuickAddItem,
	addQuickAddToShoppingList,
	changeQuickAddQuantity,
	getQuickAddItems,
	removeQuickAddItem,
	updateQuickAddItem,
} from "../_services/quick-add-service";
import { getFriendlyErrorMessage } from "../_utils/errorHandling";
import { logError } from "../_utils/logger";
import { addToast } from "../components/atoms/toast";
import { usePendingOperations } from "./usePendingOperations";
import { useSyncedCollection } from "./useSyncedCollection";

export function useQuickAddPage({
	supabase,
	orgId,
	userId,
	activeListId,
	activeListTitle = null,
	initialUserId = null,
	initialItems = null,
	setToasts,
	rememberCategoryPreference,
}) {
	const { runPending, pendingOperationFor, hasPendingOperations } =
		usePendingOperations(userId);
	const loadRows = useCallback(
		() => getQuickAddItems(supabase, userId),
		[supabase, userId],
	);
	const {
		status,
		isReady,
		isLoading,
		hasError,
		errorMessage,
		syncError,
		rows: items,
		getSession,
		refresh,
	} = useSyncedCollection({
		supabase,
		collectionName: "quickAdds",
		queryKey: userId ?? null,
		initialKey: initialUserId,
		initialRows: initialItems,
		loadRows,
		loadErrorMessage:
			"We couldn't load your quick adds. Refresh the page and try again.",
		pollInterval: 60000,
	});

	const notify = (toast) => {
		if (setToasts) {
			addToast(setToasts, toast);
		}
	};

	const handleAddItem = (item) =>
		runPending(null, "add", async () => {
			const sync = getSession();
			if (!sync) return false;
			try {
				const {
					value: { action, ...savedItem },
				} = await sync.mutate(() => addQuickAddItem(supabase, item));
				if (!sync.isCurrent()) return false;

				notify({
					title: action === "updated" ? "Quick add updated" : "Quick add saved",
					message:
						action === "updated"
							? `${savedItem.name} is now quantity ${savedItem.quantity}.`
							: `${savedItem.name} was added to your quick adds.`,
					type: "success",
				});

				return true;
			} catch (error) {
				logError("quickAdds.add", error);
				if (!sync.isCurrent()) return false;
				notify({
					title: "Couldn't save quick add",
					message: getFriendlyErrorMessage(
						error,
						`There was a problem adding ${item.name} to your quick adds.`,
					),
					type: "error",
				});

				return false;
			}
		});

	const handleRemoveItem = (removedItem) =>
		runPending(removedItem.id, "remove", async () => {
			const sync = getSession();
			if (!sync) return false;
			try {
				await sync.mutate(() => removeQuickAddItem(supabase, removedItem.id));
				if (!sync.isCurrent()) return false;

				notify({
					title: "Quick add deleted",
					message: `${removedItem.name} was removed from your quick adds.`,
					type: "success",
				});

				return true;
			} catch (error) {
				logError("quickAdds.remove", error);
				if (!sync.isCurrent()) return false;
				notify({
					title: "Couldn't delete quick add",
					message: getFriendlyErrorMessage(
						error,
						`There was a problem removing ${removedItem.name} from your quick adds.`,
					),
					type: "error",
				});

				return false;
			}
		});

	const handleChangeQuantity = (updatedItem, delta) =>
		runPending(updatedItem.id, "quantity", async () => {
			const sync = getSession();
			if (!sync) return false;
			try {
				const { value: result } = await sync.mutate(() =>
					changeQuickAddQuantity(supabase, updatedItem.id, delta),
				);
				if (!sync.isCurrent()) return false;

				notify({
					title: "Quantity updated",
					message: `${updatedItem.name} is now quantity ${result.quantity}.`,
					type: "success",
				});

				return true;
			} catch (error) {
				logError("quickAdds.changeQuantity", error);
				if (!sync.isCurrent()) return false;
				notify({
					title: "Couldn't update quantity",
					message: getFriendlyErrorMessage(
						error,
						`There was a problem updating ${updatedItem.name}.`,
					),
					type: "error",
				});

				return false;
			}
		});

	const handleAddToShoppingList = (item) =>
		runPending(item.id, "send", async () => {
			const sync = getSession();
			if (!sync) return false;
			if (!orgId || !activeListId) {
				notify({
					title: "No shopping list selected",
					message: "Create or select a list before adding items.",
					type: "warning",
				});

				return false;
			}

			try {
				const savedItem = await addQuickAddToShoppingList(
					supabase,
					item.id,
					activeListId,
				);
				if (!sync.isCurrent()) return false;

				notify({
					title: "Sent to shopping list",
					message: activeListTitle
						? `${savedItem.name} was added to ${activeListTitle}.`
						: `${savedItem.name} was added to your shopping list.`,
					type: "success",
				});

				return true;
			} catch (error) {
				logError("quickAdds.sendToList", error);
				if (!sync.isCurrent()) return false;
				notify({
					title: "Couldn't send item",
					message: getFriendlyErrorMessage(
						error,
						`There was a problem adding ${item.name} to your shopping list.`,
					),
					type: "error",
				});

				return false;
			}
		});

	const handleUpdateQuickAddItem = (itemId, updatedItem, expectedUpdatedAt) =>
		runPending(itemId, "update", async () => {
			const sync = getSession();
			if (!sync) return false;
			try {
				const currentItem = items.find((item) => item.id === itemId);

				const { value: savedItem } = await sync.mutate(() =>
					updateQuickAddItem(supabase, itemId, updatedItem, expectedUpdatedAt),
				);
				if (!sync.isCurrent()) return false;

				const nameChanged = currentItem?.name !== savedItem.name;

				const categoryChanged = currentItem?.category !== savedItem.category;

				if (nameChanged || categoryChanged) {
					void rememberCategoryPreference?.({
						name: savedItem.name,
						category: savedItem.category,
						force: true,
					});
				}

				notify({
					title: "Quick add updated",
					message: `${savedItem.name} was updated.`,
					type: "success",
				});

				return true;
			} catch (error) {
				logError("quickAdds.update", error);
				if (!sync.isCurrent()) return false;
				notify({
					title: "Couldn't update quick add",
					message: getFriendlyErrorMessage(
						error,
						"There was a problem updating that quick add.",
					),
					type: "error",
				});

				return false;
			}
		});

	return {
		status,
		isReady,
		isLoading,
		hasError,
		errorMessage,
		syncError,
		refresh,
		items,
		pendingOperationFor,
		hasPendingOperations,
		handleAddItem,
		handleRemoveItem,
		handleChangeQuantity,
		handleAddToShoppingList,
		handleUpdateQuickAddItem,
	};
}
