// @vitest-environment jsdom
import "../setup.js";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useActiveGroceryList } from "@/app/_hooks/useActiveGroceryList";
import {
	createList,
	deleteList,
	loadHouseholdLists,
	renameList,
} from "@/app/_services/list-service";
import { logError } from "@/app/_utils/logger";
import { addToast } from "@/app/components/atoms/toast";
import { createRealtimeClient, deferred } from "../helpers/collectionFixtures";

// Read the actual jsdom URL. Tests explicitly rerender after navigation;
// this does not simulate Next.js router events or history integration.
vi.mock("next/navigation", () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("@/app/_services/list-service", () => ({
	createList: vi.fn(),
	deleteList: vi.fn(),
	loadHouseholdLists: vi.fn(),
	renameList: vi.fn(),
}));
vi.mock("@/app/_utils/logger", () => ({
	logError: vi.fn(),
	logRealtimeEvent: vi.fn(),
}));
vi.mock("@/app/components/atoms/toast", () => ({ addToast: vi.fn() }));

const first = { id: "list-a", title: "Shopping List" };
const second = { id: "list-b", title: "Weekly List" };
const created = { id: "list-c", title: "New List" };
const lists = [first, second];

function navigate(search = "") {
	window.history.replaceState(null, "", `/shopping-list${search}`);
}

function currentListId() {
	return new URLSearchParams(window.location.search).get("list");
}

beforeEach(() => {
	navigate("?list=list-a");
	vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
	vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
	vi.mocked(loadHouseholdLists).mockResolvedValue(lists);
	vi.mocked(createList).mockResolvedValue(created);
	vi.mocked(renameList).mockResolvedValue({ ...first, title: "Renamed" });
	vi.mocked(deleteList).mockResolvedValue(first.id);
});

function setup(overrides = {}) {
	const props = {
		supabase: createRealtimeClient(),
		orgId: "org-a",
		initialLists: lists,
		setToasts: vi.fn(),
		canManageLists: true,
		...overrides,
	};
	return {
		...renderHook((input) => useActiveGroceryList(input), {
			initialProps: props,
		}),
		props,
	};
}

async function flush() {
	await act(async () => {
		// Flush queued coordinator reads and React updates.
	});
}

describe("useActiveGroceryList", () => {
	it("selects a requested list and loads the correct household", async () => {
		navigate("?list=list-b");
		const { result, props } = setup();
		await flush();
		expect(result.current.isReady).toBe(true);
		expect(result.current.activeList).toEqual(second);
		expect(loadHouseholdLists).toHaveBeenCalledWith(
			props.supabase,
			"org-a",
			expect.any(Function),
		);
		const [channel] = props.supabase.getChannels();
		expect(props.supabase.channel).toHaveBeenCalledWith("bastet:lists:org-a", {
			config: { private: true },
		});
		expect(channel.on).toHaveBeenCalledWith(
			"broadcast",
			{ event: "changed" },
			expect.any(Function),
		);
	});

	it("selects the first list when the URL has no selection and preserves other parameters", async () => {
		navigate("?view=all#items");
		const { result } = setup();
		await flush();
		expect(result.current.activeList).toEqual(first);
		expect(currentListId()).toBe(first.id);
		expect(new URLSearchParams(window.location.search).get("view")).toBe("all");
		expect(window.location.hash).toBe("#items");
	});

	it("switches to a known list but ignores an unknown selection", async () => {
		const { result, props, rerender } = setup();
		await flush();
		act(() => result.current.handleSelectList("missing"));
		expect(currentListId()).toBe(first.id);
		act(() => result.current.handleSelectList(second.id));
		expect(currentListId()).toBe(second.id);
		rerender(props);
		expect(result.current.activeList).toEqual(second);
	});

	it("waits for a requested list that is not yet in the server rows", async () => {
		navigate("?list=list-c");
		const read = deferred();
		vi.mocked(loadHouseholdLists).mockReturnValue(read.promise);
		const { result } = setup();
		expect(result.current.isLoading).toBe(true);
		expect(result.current.activeList).toBeNull();
		await flush();
		await act(async () => read.resolve([...lists, created]));
		expect(result.current.activeList).toEqual(created);
		expect(currentListId()).toBe(created.id);
	});

	it("falls back after confirming a requested list is missing", async () => {
		navigate("?list=deleted");
		const { result, props, rerender } = setup();
		await flush();
		expect(currentListId()).toBe(first.id);
		rerender(props);
		expect(result.current.isReady).toBe(true);
		expect(result.current.activeList).toEqual(first);
	});

	it("does not fall back when refreshing the missing selection fails", async () => {
		navigate("?list=unknown");
		vi.mocked(loadHouseholdLists).mockRejectedValue(new Error("offline"));
		const { result } = setup();
		await flush();
		expect(result.current.hasError).toBe(true);
		expect(result.current.activeList).toBeNull();
		expect(result.current.errorMessage).toContain(
			"couldn't verify the selected shopping list",
		);
		expect(currentListId()).toBe("unknown");
	});

	it("does not overwrite a newer URL when a missing-list refresh finishes", async () => {
		navigate("?list=unknown");
		const read = deferred();
		vi.mocked(loadHouseholdLists).mockReturnValue(read.promise);
		const { result, props, rerender } = setup();
		await flush();
		navigate("?list=list-b");
		rerender(props);
		await act(async () => read.resolve(lists));
		expect(currentListId()).toBe(second.id);
		expect(result.current.activeList).toEqual(second);
	});

	it("loads lists when no initial server rows are available", async () => {
		const read = deferred();
		vi.mocked(loadHouseholdLists).mockReturnValue(read.promise);
		const { result } = setup({ initialLists: [] });
		expect(result.current.isLoading).toBe(true);
		await flush();
		await act(async () => read.resolve(lists));
		expect(result.current.activeList).toEqual(first);
	});

	it("creates a list, refreshes the collection and selects the new list", async () => {
		const { result, props, rerender } = setup();
		await flush();
		vi.mocked(loadHouseholdLists).mockResolvedValue([...lists, created]);
		await act(async () => {
			expect(await result.current.handleCreateList("New List")).toEqual(
				created,
			);
		});
		expect(createList).toHaveBeenCalledWith(
			props.supabase,
			props.orgId,
			"New List",
		);
		expect(currentListId()).toBe(created.id);
		rerender(props);
		expect(result.current.activeList).toEqual(created);
		expect(addToast).toHaveBeenCalledWith(
			props.setToasts,
			expect.objectContaining({ type: "success", title: "List created" }),
		);
	});

	it("does not redirect if the user navigates while list creation is pending", async () => {
		const write = deferred();
		vi.mocked(createList).mockReturnValue(write.promise);
		const { result, props, rerender } = setup();
		await flush();
		let pending;
		act(() => {
			pending = result.current.handleCreateList("New List");
		});
		act(() => result.current.handleSelectList(second.id));
		rerender(props);
		vi.mocked(loadHouseholdLists).mockResolvedValue([...lists, created]);
		await act(async () => {
			write.resolve(created);
			await pending;
		});
		expect(currentListId()).toBe(second.id);
		expect(result.current.activeList).toEqual(second);
	});

	it("renames a list and publishes refreshed rows", async () => {
		const renamed = { ...first, title: "Renamed" };
		const { result, props } = setup();
		await flush();
		vi.mocked(loadHouseholdLists).mockResolvedValue([renamed, second]);
		await act(async () => {
			expect(
				await result.current.handleRenameList(first.id, renamed.title),
			).toEqual(renamed);
		});
		expect(renameList).toHaveBeenCalledWith(
			props.supabase,
			first.id,
			renamed.title,
		);
		expect(result.current.activeList).toEqual(renamed);
	});

	it("deletes a non-active list and refreshes the collection", async () => {
		const { result, props } = setup();
		await flush();
		vi.mocked(deleteList).mockResolvedValue(second.id);
		vi.mocked(loadHouseholdLists).mockResolvedValue([first]);
		await act(async () => {
			expect(await result.current.handleDeleteList(second.id)).toBe(second.id);
		});
		expect(deleteList).toHaveBeenCalledWith(props.supabase, second.id);
		expect(result.current.lists).toEqual([first]);
		expect(currentListId()).toBe(first.id);
	});

	it("prevents members from managing lists", async () => {
		const { result, props } = setup({ canManageLists: false });
		await flush();
		await act(async () => {
			expect(await result.current.handleCreateList("New")).toBeNull();
			expect(await result.current.handleRenameList(first.id, "New")).toBeNull();
			expect(await result.current.handleDeleteList(second.id)).toBeNull();
		});
		expect(createList).not.toHaveBeenCalled();
		expect(renameList).not.toHaveBeenCalled();
		expect(deleteList).not.toHaveBeenCalled();
		expect(addToast).toHaveBeenCalledTimes(3);
		expect(addToast).toHaveBeenCalledWith(
			props.setToasts,
			expect.objectContaining({
				type: "warning",
				title: "Administrator access required",
			}),
		);
	});

	it("prevents deleting the only list or a missing list", async () => {
		vi.mocked(loadHouseholdLists).mockResolvedValue([first]);
		const { result, props } = setup({ initialLists: [first] });
		await flush();
		await act(async () => {
			expect(await result.current.handleDeleteList("missing")).toBeNull();
			expect(await result.current.handleDeleteList(first.id)).toBeNull();
		});
		expect(deleteList).not.toHaveBeenCalled();
		expect(addToast).toHaveBeenCalledTimes(1);
		expect(addToast).toHaveBeenCalledWith(
			props.setToasts,
			expect.objectContaining({ title: "Can't delete only list" }),
		);
	});

	it.each([
		["create", createList, "handleCreateList", ["New"], "Couldn't create list"],
		[
			"rename",
			renameList,
			"handleRenameList",
			[first.id, "New"],
			"Couldn't rename list",
		],
		[
			"delete",
			deleteList,
			"handleDeleteList",
			[second.id],
			"Couldn't delete list",
		],
	])(
		"reports a %s failure without changing the collection",
		async (operation, service, handler, args, title) => {
			const error = new Error("write failed");
			vi.mocked(service).mockRejectedValueOnce(error);
			const { result, props } = setup();
			await flush();
			await act(async () => {
				expect(await result.current[handler](...args)).toBeNull();
			});
			expect(result.current.lists).toEqual(lists);
			expect(logError).toHaveBeenCalledWith(`lists.${operation}`, error);
			expect(addToast).toHaveBeenCalledWith(
				props.setToasts,
				expect.objectContaining({ type: "error", title }),
			);
		},
	);

	it("does not show old household rows or notify when an old mutation finishes", async () => {
		const write = deferred();
		const newRead = deferred();
		const other = { id: "other-list", title: "Other household" };
		vi.mocked(createList).mockReturnValue(write.promise);
		const { result, props, rerender } = setup();
		await flush();
		let pending;
		act(() => {
			pending = result.current.handleCreateList("New List");
		});
		navigate("?list=other-list");
		vi.mocked(loadHouseholdLists).mockReturnValue(newRead.promise);
		rerender({ ...props, orgId: "org-b" });
		expect(result.current.lists).toEqual([]);
		expect(result.current.activeList).toBeNull();
		await flush();
		await act(async () => {
			newRead.resolve([other]);
			write.resolve(created);
			expect(await pending).toBeNull();
		});
		expect(result.current.activeList).toEqual(other);
		expect(currentListId()).toBe(other.id);
		expect(addToast).not.toHaveBeenCalled();
	});
});
