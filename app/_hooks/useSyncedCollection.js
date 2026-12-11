"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { logError } from "../_utils/logger";
import { createRefreshCoordinator } from "../_utils/refreshCoordinator";

let subscriptionSequence = 0;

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

		const refreshIfVisible = () => {
			if (document.visibilityState === "visible") coordinator.invalidate();
		};

		let channel;
		if (realtimeTable) {
			const filter = {
				schema: "public",
				table: realtimeTable,
				...(realtimeFilter ? { filter: realtimeFilter } : {}),
			};

			channel = supabase
				.channel(
					`bastet:${realtimeTable}:${queryKey}:${++subscriptionSequence}`,
				)
				.on(
					"postgres_changes",
					{ ...filter, event: "*" },
					coordinator.invalidate,
				)
				.subscribe((status, error) => {
					if (!coordinator.isCurrent()) return;

					if (status === "SUBSCRIBED") {
						coordinator.invalidate();
					} else if (
						status === "CHANNEL_ERROR" ||
						status === "TIMED_OUT" ||
						status === "CLOSED"
					) {
						logError(`${collectionName}.realtime`, {
							code: status,
							cause: error,
						});
					}
				});
		}

		coordinator.invalidate();

		document.addEventListener("visibilitychange", refreshIfVisible);
		window.addEventListener("online", refreshIfVisible);
		window.addEventListener("pageshow", refreshIfVisible);
		window.addEventListener("focus", refreshIfVisible);
		const timer =
			pollInterval > 0
				? window.setInterval(() => {
						if (document.visibilityState === "visible") coordinator.poll();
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
			if (channel) void supabase.removeChannel(channel);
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
