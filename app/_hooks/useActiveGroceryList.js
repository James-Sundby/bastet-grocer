"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect } from "react";
import {
	createList,
	deleteList,
	ensureDefaultList,
	getLists,
	renameList,
} from "../_services/list-service";
import { getFriendlyErrorMessage } from "../_utils/errorHandling";
import { buildListUrl, resolveActiveList } from "../_utils/listSelection";
import { logError } from "../_utils/logger";
import { addToast } from "../components/atoms/toast";
import { useSyncedCollection } from "./useSyncedCollection";

function replaceListUrl(listId) {
	const url = new URL(window.location.href);

	if (url.searchParams.get("list") === listId) return;

	window.history.replaceState(null, "", buildListUrl(url.href, listId));
}

export function useActiveGroceryList({
	supabase,
	orgId,
	initialLists = null,
	setToasts,
	canManageLists = false,
}) {
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const requestedListId = searchParams.get("list");

	const loadRows = useCallback(
		async (isCurrent) => {
			let lists = await getLists(supabase, orgId);

			if (!lists.length && isCurrent()) {
				await ensureDefaultList(supabase);

				if (isCurrent()) {
					lists = await getLists(supabase, orgId);
				}
			}

			if (!lists.length) {
				throw new Error("No household shopping lists are available.");
			}

			return lists;
		},
		[supabase, orgId],
	);

	const collection = useSyncedCollection({
		supabase,
		collectionName: "lists",
		queryKey: orgId ?? null,
		initialKey: orgId,
		initialRows: initialLists?.length ? initialLists : null,
		loadRows,
		loadErrorMessage:
			"We couldn't load your household lists. Refresh the page and try again.",
		realtimeTable: "lists",
		realtimeFilter: `org_id=eq.${orgId}`,
	});

	const {
		rows: lists,
		isReady: hasLoadedLists,
		getSession,
		syncError,
	} = collection;

	const isRequestedListMissing =
		Boolean(requestedListId) &&
		!lists.some((list) => list.id === requestedListId);

	const activeList = isRequestedListMissing
		? null
		: resolveActiveList(lists, requestedListId);

	const activeListId = activeList?.id ?? null;

	const hasSelectionError =
		hasLoadedLists && isRequestedListMissing && syncError;

	const isReady = hasLoadedLists && !isRequestedListMissing;

	const status =
		isRequestedListMissing && hasLoadedLists
			? hasSelectionError
				? "error"
				: "loading"
			: collection.status;

	useEffect(() => {
		const sync = getSession();

		if (!sync || !hasLoadedLists) return;

		const isCurrentUrl = () => {
			const url = new URL(window.location.href);

			return (
				url.pathname === pathname &&
				url.searchParams.get("list") === requestedListId
			);
		};

		if (!isCurrentUrl()) return;

		if (!requestedListId) {
			if (activeListId) {
				replaceListUrl(activeListId);
			}

			return;
		}

		if (!isRequestedListMissing || syncError) return;

		let cancelled = false;

		void sync.refresh().then((rows) => {
			if (cancelled || !sync.isCurrent() || !rows?.length || !isCurrentUrl()) {
				return;
			}

			if (!rows.some((list) => list.id === requestedListId)) {
				replaceListUrl(rows[0].id);
			}
		});

		return () => {
			cancelled = true;
		};
	}, [
		hasLoadedLists,
		isRequestedListMissing,
		activeListId,
		requestedListId,
		pathname,
		getSession,
		syncError,
	]);

	const notify = (toast) => {
		if (setToasts) {
			addToast(setToasts, toast);
		}
	};

	const handleSelectList = (listId) => {
		if (!getSession() || !lists.some((list) => list.id === listId)) {
			return;
		}

		replaceListUrl(listId);
	};

	const requireListManagement = () => {
		if (canManageLists) return true;

		notify({
			title: "Administrator access required",
			message: "Only household administrators can manage shopping lists.",
			type: "warning",
		});

		return false;
	};

	const handleCreateList = async (title) => {
		const sync = getSession();

		if (!sync || !requireListManagement() || !orgId) {
			return null;
		}

		const originalUrl = window.location.href;

		try {
			const { value: newList, rows } = await sync.mutate(() =>
				createList(supabase, orgId, title),
			);

			if (!sync.isCurrent()) return null;

			if (
				window.location.href === originalUrl &&
				rows?.some((list) => list.id === newList.id)
			) {
				replaceListUrl(newList.id);
			}

			notify({
				title: "List created",
				message: `${newList.title} is ready.`,
				type: "success",
			});

			return newList;
		} catch (error) {
			logError("lists.create", error);
			if (!sync.isCurrent()) return null;

			notify({
				title: "Couldn't create list",
				message: getFriendlyErrorMessage(
					error,
					"There was a problem creating your shopping list.",
				),
				type: "error",
			});

			return null;
		}
	};

	const handleRenameList = async (listId, title) => {
		const sync = getSession();

		if (!sync || !requireListManagement()) return null;

		try {
			const { value: renamedList } = await sync.mutate(() =>
				renameList(supabase, listId, title),
			);

			if (!sync.isCurrent()) return null;

			notify({
				title: "List renamed",
				message: `This list is now called ${renamedList.title}.`,
				type: "success",
			});

			return renamedList;
		} catch (error) {
			logError("lists.rename", error);
			if (!sync.isCurrent()) return null;

			notify({
				title: "Couldn't rename list",
				message: getFriendlyErrorMessage(
					error,
					"There was a problem renaming your shopping list.",
				),
				type: "error",
			});

			return null;
		}
	};

	const handleDeleteList = async (listId) => {
		const sync = getSession();

		if (!sync || !requireListManagement()) return null;

		const deletedList = lists.find((list) => list.id === listId);

		if (!deletedList) return null;

		if (lists.length <= 1) {
			notify({
				title: "Can't delete only list",
				message: "Every household needs at least one shopping list.",
				type: "warning",
			});

			return null;
		}

		try {
			const { value: deletedId } = await sync.mutate(() =>
				deleteList(supabase, listId),
			);

			if (!sync.isCurrent()) return null;

			notify({
				title: "List deleted",
				message: `${deletedList.title} was deleted.`,
				type: "success",
			});

			return deletedId;
		} catch (error) {
			logError("lists.delete", error);
			if (!sync.isCurrent()) return null;

			notify({
				title: "Couldn't delete list",
				message: getFriendlyErrorMessage(
					error,
					"There was a problem deleting your shopping list.",
				),
				type: "error",
			});

			return null;
		}
	};

	return {
		status,
		isReady,
		isLoading: status === "loading",
		hasError: status === "error",
		errorMessage: hasSelectionError
			? "We couldn't verify the selected shopping list. Refresh the page and try again."
			: collection.errorMessage,
		syncError: collection.syncError,
		refresh: collection.refresh,
		lists,
		activeList,
		activeListId,
		handleSelectList,
		handleCreateList,
		handleRenameList,
		handleDeleteList,
	};
}
