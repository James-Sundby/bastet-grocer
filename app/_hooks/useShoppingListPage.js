"use client";

import { useCallback } from "react";
import {
	addItem,
	changeItemQuantity,
	clearCompletedItems,
	clearShoppingList,
	getShoppingList,
	removeItem,
	updateItem,
	updateItemStatus,
} from "../_services/item-service";
import { getFriendlyErrorMessage } from "../_utils/errorHandling";
import { logError } from "../_utils/logger";
import { addToast } from "../components/atoms/toast";
import { usePendingOperations } from "./usePendingOperations";
import { useSyncedCollection } from "./useSyncedCollection";

export function useShoppingListPage({
	supabase,
	orgId,
	activeListId,
	initialListId = null,
	initialItems = null,
	setToasts,
	rememberCategoryPreference,
	canDeleteItems = false,
}) {
	const itemQueryKey =
		orgId && activeListId ? `${orgId}:${activeListId}` : null;
	const initialKey =
		orgId && initialListId ? `${orgId}:${initialListId}` : null;
	const { runPending, pendingOperationFor, hasPendingOperations } =
		usePendingOperations(itemQueryKey);
	const loadRows = useCallback(
		() => getShoppingList(supabase, activeListId, orgId),
		[supabase, activeListId, orgId],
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
		collectionName: "items",
		queryKey: itemQueryKey,
		initialKey,
		initialRows: initialItems,
		loadRows,
		loadErrorMessage:
			"We couldn't load your shopping list. Refresh the page and try again.",
		realtimeTable: "items",
		realtimeFilter: `list_id=eq.${activeListId}`,
	});

	const completedCount = items.filter((item) => item.completed).length;
	const remainingCount = items.length - completedCount;
	const hasCompletedItems = completedCount > 0;
	const showActionGroup = items.length > 1;

	const notify = (toast) => {
		if (setToasts) addToast(setToasts, toast);
	};

	const requireItemDeletion = () => {
		if (canDeleteItems) {
			return true;
		}

		notify({
			title: "Administrator access required",
			message: "Only household administrators can remove grocery items.",
			type: "warning",
		});

		return false;
	};

	const handleAddItem = (item) =>
		runPending(null, "add", async () => {
			const sync = getSession();
			if (!sync) return false;
			if (!activeListId) {
				notify({
					title: "No list selected",
					message: "Create or select a list before adding items.",
					type: "warning",
				});

				return false;
			}

			try {
				const { value: savedItem } = await sync.mutate(() =>
					addItem(supabase, orgId, activeListId, item),
				);
				if (!sync.isCurrent()) return false;

				const wasExistingItem = items.some(
					(currentItem) => currentItem.id === savedItem.id,
				);

				notify({
					title: wasExistingItem ? "Quantity updated" : "Item added",
					message: wasExistingItem
						? `${savedItem.name} is now quantity ${savedItem.quantity}.`
						: `${savedItem.name} was added to your list.`,
					type: "success",
				});

				return true;
			} catch (error) {
				logError("items.add", error);
				if (!sync.isCurrent()) return false;
				notify({
					title: "Couldn't add item",
					message: getFriendlyErrorMessage(
						error,
						`There was a problem adding ${item.name} to your shopping list.`,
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
			if (!requireItemDeletion()) return false;

			try {
				await sync.mutate(() => removeItem(supabase, removedItem.id));
				if (!sync.isCurrent()) return false;

				notify({
					title: "Item deleted",
					message: `${removedItem.name} was removed from your list.`,
					type: "success",
				});

				return true;
			} catch (error) {
				logError("items.remove", error);
				if (!sync.isCurrent()) return false;
				notify({
					title: "Couldn't delete item",
					message: getFriendlyErrorMessage(
						error,
						`There was a problem removing ${removedItem.name} from your shopping list.`,
					),
					type: "error",
				});

				return false;
			}
		});

	const handleItemStatusChange = (itemId, completed) =>
		runPending(itemId, "status", async () => {
			const sync = getSession();
			if (!sync) return false;
			try {
				await sync.mutate(() => updateItemStatus(supabase, itemId, completed));
				if (!sync.isCurrent()) return false;
				return true;
			} catch (error) {
				logError("items.updateStatus", error);
				if (!sync.isCurrent()) return false;
				notify({
					title: "Couldn't update item",
					message: getFriendlyErrorMessage(
						error,
						"There was a problem updating that item.",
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
					changeItemQuantity(supabase, updatedItem.id, delta),
				);
				if (!sync.isCurrent()) return false;

				notify({
					title: "Quantity updated",
					message: `${updatedItem.name} is now quantity ${result.quantity}.`,
					type: "success",
				});

				return true;
			} catch (error) {
				logError("items.changeQuantity", error);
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

	const handleUpdateItem = (itemId, updatedItem, expectedUpdatedAt) =>
		runPending(itemId, "update", async () => {
			const sync = getSession();
			if (!sync) return false;
			try {
				const currentItem = items.find((item) => item.id === itemId);

				const { value: savedItem } = await sync.mutate(() =>
					updateItem(supabase, itemId, updatedItem, expectedUpdatedAt),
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
					title: "Item updated",
					message: `${savedItem.name} was updated.`,
					type: "success",
				});

				return true;
			} catch (error) {
				logError("items.update", error);
				if (!sync.isCurrent()) return false;
				notify({
					title: "Couldn't update item",
					message: getFriendlyErrorMessage(
						error,
						"There was a problem updating that item.",
					),
					type: "error",
				});

				return false;
			}
		});

	const handleClearShoppingList = () =>
		runPending(null, "clear", async () => {
			const sync = getSession();
			if (!sync) return false;
			if (!requireItemDeletion()) return false;
			if (!activeListId || !items.length) return false;

			try {
				const { value: deletedIds } = await sync.mutate(() =>
					clearShoppingList(supabase, activeListId),
				);
				if (!sync.isCurrent()) return false;

				notify({
					title: "Shopping list cleared",
					message: `${deletedIds.length} item${deletedIds.length === 1 ? "" : "s"} removed from your list.`,
					type: "success",
				});

				return true;
			} catch (error) {
				logError("items.clear", error);
				if (!sync.isCurrent()) return false;
				notify({
					title: "Couldn't clear list",
					message: getFriendlyErrorMessage(
						error,
						"There was a problem clearing your shopping list.",
					),
					type: "error",
				});

				return false;
			}
		});

	const handleClearCompleted = () =>
		runPending(null, "clearCompleted", async () => {
			const sync = getSession();
			if (!sync) return false;
			if (!requireItemDeletion()) return false;
			if (!activeListId || !completedCount) return false;

			try {
				const { value: deletedCount } = await sync.mutate(() =>
					clearCompletedItems(supabase, activeListId),
				);
				if (!sync.isCurrent()) return false;

				if (deletedCount === 0) {
					notify({
						title: "No checked items to clear",
						message:
							"No checked items were removed. Refresh your shopping list if it is out of date.",
						type: "info",
					});
				} else {
					notify({
						title: "Checked items cleared",
						message: `${deletedCount} checked item${
							deletedCount === 1 ? "" : "s"
						} removed from your list.`,
						type: "success",
					});
				}

				return true;
			} catch (error) {
				logError("items.clearCompleted", error);
				if (!sync.isCurrent()) return false;
				notify({
					title: "Couldn't clear checked items",
					message: getFriendlyErrorMessage(
						error,
						"There was a problem clearing checked items.",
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
		completedCount,
		remainingCount,
		hasCompletedItems,
		showActionGroup,
		handleAddItem,
		handleRemoveItem,
		handleItemStatusChange,
		handleChangeQuantity,
		handleUpdateItem,
		handleClearShoppingList,
		handleClearCompleted,
	};
}
