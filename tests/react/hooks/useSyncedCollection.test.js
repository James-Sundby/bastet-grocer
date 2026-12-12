// @vitest-environment jsdom
import "../setup.js";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSyncedCollection } from "@/app/_hooks/useSyncedCollection";
import { logError } from "@/app/_utils/logger";
import { createRealtimeClient, deferred } from "../helpers/collectionFixtures";

vi.mock("@/app/_utils/logger", () => ({
	logError: vi.fn(),
	logRealtimeEvent: vi.fn(),
}));

const milk = { id: "milk", name: "Milk" };
const bread = { id: "bread", name: "Bread" };
const message = "Couldn't load items.";
let visibility;
let online;

beforeEach(() => {
	visibility = "visible";
	online = true;
	vi.spyOn(document, "visibilityState", "get").mockImplementation(
		() => visibility,
	);
	vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
	// Leave queueMicrotask real: the refresh coordinator uses it to batch reads.
	vi.useFakeTimers({
		toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"],
	});
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

function setup(overrides = {}, options = {}) {
	const props = {
		supabase: createRealtimeClient(),
		collectionName: "items",
		queryKey: "list-a",
		loadRows: vi.fn().mockResolvedValue([milk]),
		loadErrorMessage: message,
		pollInterval: 0,
		...overrides,
	};
	return {
		...renderHook((input) => useSyncedCollection(input), {
			initialProps: props,
			...options,
		}),
		props,
	};
}

async function flush() {
	await act(async () => {
		// Flush queued coordinator reads and React updates.
	});
}

async function fire(target, type) {
	await act(async () => {
		target.dispatchEvent(new Event(type));
	});
}

describe("useSyncedCollection", () => {
	it("is idle without a collection key", async () => {
		const { result, props } = setup({ queryKey: null });
		await flush();
		expect(result.current.status).toBe("idle");
		expect(result.current.rows).toEqual([]);
		expect(result.current.getSession()).toBeNull();
		await expect(result.current.refresh()).resolves.toBeNull();
		expect(props.loadRows).not.toHaveBeenCalled();
	});

	it("loads a collection and publishes its rows", async () => {
		const read = deferred();
		const { result } = setup({ loadRows: vi.fn(() => read.promise) });
		expect(result.current.isLoading).toBe(true);
		await flush();
		await act(async () => read.resolve([milk]));
		expect(result.current.isReady).toBe(true);
		expect(result.current.rows).toEqual([milk]);
	});

	it("shows matching server rows while refreshing", async () => {
		const read = deferred();
		const { result } = setup({
			initialKey: "list-a",
			initialRows: [milk],
			loadRows: vi.fn(() => read.promise),
		});
		expect(result.current.rows).toEqual([milk]);
		expect(result.current.isReady).toBe(true);
		await flush();
		await act(async () => read.resolve([bread]));
		expect(result.current.rows).toEqual([bread]);
	});

	it("does not expose initial rows for another collection", async () => {
		const { result } = setup({ initialKey: "list-b", initialRows: [bread] });
		expect(result.current.rows).toEqual([]);
		expect(result.current.isLoading).toBe(true);
		await flush();
		expect(result.current.rows).toEqual([milk]);
	});

	it("shows an initial load error and permits manual recovery", async () => {
		const error = new Error("load failed");
		const loadRows = vi
			.fn()
			.mockRejectedValueOnce(error)
			.mockResolvedValue([milk]);
		const { result } = setup({ loadRows });
		await flush();
		expect(result.current.hasError).toBe(true);
		expect(result.current.errorMessage).toBe(message);
		expect(result.current.rows).toEqual([]);
		expect(logError).toHaveBeenCalledWith("items.load", error);
		await act(async () => {
			expect(await result.current.refresh()).toEqual([milk]);
		});
		expect(result.current.isReady).toBe(true);
		expect(result.current.errorMessage).toBeNull();
	});

	it("retains existing rows on a background failure and clears the warning on recovery", async () => {
		const loadRows = vi
			.fn()
			.mockResolvedValueOnce([milk])
			.mockRejectedValueOnce(new Error("offline"))
			.mockResolvedValue([bread]);
		const { result } = setup({ loadRows });
		await flush();
		await act(async () => {
			await result.current.refresh();
		});
		expect(result.current.syncError).toBe(true);
		expect(result.current.isReady).toBe(true);
		expect(result.current.rows).toEqual([milk]);
		await act(async () => {
			await result.current.refresh();
		});
		expect(result.current.syncError).toBe(false);
		expect(result.current.rows).toEqual([bread]);
	});

	it("ignores a pending response from the previous collection", async () => {
		const oldRead = deferred();
		const newRead = deferred();
		const { result, props, rerender } = setup({
			loadRows: vi.fn(() => oldRead.promise),
		});
		await flush();
		const oldSession = result.current.getSession();
		rerender({
			...props,
			queryKey: "list-b",
			loadRows: vi.fn(() => newRead.promise),
		});
		expect(oldSession.isCurrent()).toBe(false);
		expect(result.current.rows).toEqual([]);
		await flush();
		await act(async () => newRead.resolve([bread]));
		await act(async () => oldRead.resolve([milk]));
		expect(result.current.rows).toEqual([bread]);
	});

	it("subscribes with the intended filter and refreshes on a database change", async () => {
		const loadRows = vi
			.fn()
			.mockResolvedValueOnce([milk])
			.mockResolvedValue([bread]);
		const { result, props } = setup({
			loadRows,
			realtimeTable: "items",
			realtimeFilter: "list_id=eq.list-a",
		});
		await flush();
		const [channel] = props.supabase.getChannels();
		expect(channel.topic).toMatch(/^bastet:items:list-a:\d+$/);
		expect(channel.on).toHaveBeenCalledWith(
			"postgres_changes",
			{
				schema: "public",
				table: "items",
				event: "*",
				filter: "list_id=eq.list-a",
			},
			expect.any(Function),
		);
		await act(async () => channel.emitChange());
		expect(result.current.rows).toEqual([bread]);
	});

	it("polls only while the document is visible and online", async () => {
		const { props } = setup({ pollInterval: 1000 });
		await flush();
		await act(async () => vi.advanceTimersByTimeAsync(1000));
		expect(props.loadRows).toHaveBeenCalledTimes(2);
		visibility = "hidden";
		await act(async () => vi.advanceTimersByTimeAsync(1000));
		expect(props.loadRows).toHaveBeenCalledTimes(2);
		visibility = "visible";
		online = false;
		await act(async () => vi.advanceTimersByTimeAsync(1000));
		expect(props.loadRows).toHaveBeenCalledTimes(2);
		online = true;
		await act(async () => vi.advanceTimersByTimeAsync(1000));
		expect(props.loadRows).toHaveBeenCalledTimes(3);
	});

	it.each(["focus", "online", "pageshow", "visibilitychange"])(
		"refreshes on %s when available",
		async (event) => {
			const { props } = setup();
			await flush();
			await fire(event === "visibilitychange" ? document : window, event);
			expect(props.loadRows).toHaveBeenCalledTimes(2);
		},
	);

	it("defers subscription creation while hidden and resumes on visibility change", async () => {
		visibility = "hidden";
		const { props } = setup({ realtimeTable: "items" });
		await flush();
		expect(props.supabase.channel).not.toHaveBeenCalled();
		await fire(window, "focus");
		expect(props.loadRows).toHaveBeenCalledTimes(1);
		visibility = "visible";
		await fire(document, "visibilitychange");
		expect(props.supabase.channel).toHaveBeenCalledTimes(1);
		expect(props.loadRows).toHaveBeenCalledTimes(2);
	});

	it("disposes the coordinator, channel, polling and event handlers on unmount", async () => {
		const { result, props, unmount } = setup({
			realtimeTable: "items",
			pollInterval: 1000,
		});
		await flush();
		const session = result.current.getSession();
		const [channel] = props.supabase.getChannels();
		unmount();
		expect(session.isCurrent()).toBe(false);
		expect(props.supabase.removeChannel).toHaveBeenCalledWith(channel);
		await act(async () => {
			channel.emitChange();
			window.dispatchEvent(new Event("focus"));
			document.dispatchEvent(new Event("visibilitychange"));
			await vi.advanceTimersByTimeAsync(3000);
		});
		expect(props.loadRows).toHaveBeenCalledTimes(1);
	});

	it("retains only one active channel after Strict Mode effect replay", async () => {
		const { props, unmount } = setup(
			{ realtimeTable: "items" },
			{ reactStrictMode: true },
		);
		await flush();
		expect(props.supabase.getChannels()).toHaveLength(1);
		unmount();
		expect(props.supabase.getChannels()).toHaveLength(0);
	});
});
