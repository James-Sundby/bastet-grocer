"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { logError, logRealtimeEvent } from "../_utils/logger";
import { createRealtimeSubscription } from "../_utils/realtimeSubscription";
import { createRefreshCoordinator } from "../_utils/refreshCoordinator";

export function useSyncedCollection({
	supabase,
	collectionName,
	queryKey,
	initialKey = null,
	initialRows = null,
	loadRows,
	loadErrorMessage,
	realtimeTable = null,
	realtimeFilter = null,
	pollInterval = 30000,
}) {
	const sessionRef = useRef(null);
	const [state, setState] = useState(() => ({
		queryKey: initialKey,
		status: initialKey && Array.isArray(initialRows) ? "success" : "idle",
		rows: Array.isArray(initialRows) ? initialRows : [],
		errorMessage: null,
		syncError: false,
	}));

	const status = !queryKey
		? "idle"
		: state.queryKey !== queryKey || state.status === "idle"
			? "loading"
			: state.status;

	useLayoutEffect(() => {
		if (!queryKey) return undefined;

		const coordinator = createRefreshCoordinator({
			load: loadRows,
			onSuccess: (rows) => {
				setState({
					queryKey,
					status: "success",
					rows,
					errorMessage: null,
					syncError: false,
				});
			},
			onError: (error) => {
				logError(`${collectionName}.load`, error);
				setState((current) => {
					if (current.queryKey === queryKey && current.status === "success") {
						return { ...current, syncError: true };
					}

					return {
						queryKey,
						status: "error",
						rows: [],
						errorMessage: loadErrorMessage,
						syncError: false,
					};
				});
			},
		});

		const session = { queryKey, supabase, coordinator };
		sessionRef.current = session;

		const canConnect = () =>
			document.visibilityState === "visible" && navigator.onLine !== false;

		const subscription = realtimeTable
			? createRealtimeSubscription({
					supabase,
					topic: `bastet:${realtimeTable}:${queryKey}`,
					filter: {
						schema: "public",
						table: realtimeTable,
						event: "*",
						...(realtimeFilter ? { filter: realtimeFilter } : {}),
					},
					invalidate: coordinator.invalidate,
					onError: (error) => logError(`${collectionName}.realtime`, error),
					onRecoveryEvent: (event) =>
						logRealtimeEvent(`${collectionName}.realtime`, event),
					canConnect,
				})
			: null;

		const refreshIfVisible = () => {
			if (!canConnect()) return;
			subscription?.resume();
			coordinator.invalidate();
		};

		subscription?.resume();

		coordinator.invalidate();

		document.addEventListener("visibilitychange", refreshIfVisible);
		window.addEventListener("online", refreshIfVisible);
		window.addEventListener("pageshow", refreshIfVisible);
		window.addEventListener("focus", refreshIfVisible);
		const timer =
			pollInterval > 0
				? window.setInterval(() => {
						if (canConnect()) {
							subscription?.resume();
							coordinator.poll();
						}
					}, pollInterval)
				: null;

		return () => {
			coordinator.dispose();
			if (sessionRef.current === session) sessionRef.current = null;
			if (timer !== null) window.clearInterval(timer);
			document.removeEventListener("visibilitychange", refreshIfVisible);
			window.removeEventListener("online", refreshIfVisible);
			window.removeEventListener("pageshow", refreshIfVisible);
			window.removeEventListener("focus", refreshIfVisible);
			subscription?.dispose();
		};
	}, [
		supabase,
		collectionName,
		queryKey,
		loadRows,
		loadErrorMessage,
		realtimeTable,
		realtimeFilter,
		pollInterval,
	]);

	const getSession = useCallback(() => {
		const session = sessionRef.current;
		return session?.queryKey === queryKey && session.supabase === supabase
			? session.coordinator
			: null;
	}, [queryKey, supabase]);

	const refresh = useCallback(
		() => getSession()?.refresh() ?? Promise.resolve(null),
		[getSession],
	);

	return {
		status,
		isReady: status === "success",
		isLoading: status === "loading",
		hasError: status === "error",
		errorMessage: status === "error" ? state.errorMessage : null,
		rows: status === "success" ? state.rows : [],
		syncError: status === "success" && state.syncError,
		getSession,
		refresh,
	};
}
