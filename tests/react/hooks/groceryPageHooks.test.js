// @vitest-environment jsdom
import "../setup.js";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useQuickAddPage } from "@/app/_hooks/useQuickAddPage";
import { useShoppingListPage } from "@/app/_hooks/useShoppingListPage";
import * as shopping from "@/app/_services/item-service";
import * as quick from "@/app/_services/quick-add-service";
import { logError } from "@/app/_utils/logger";
import { createRealtimeClient, deferred } from "../helpers/collectionFixtures";

vi.mock("@/app/_services/item-service", () => ({
	getShoppingList: vi.fn(),
	addItem: vi.fn(),
	removeItem: vi.fn(),
	updateItemStatus: vi.fn(),
	changeItemQuantity: vi.fn(),
	updateItem: vi.fn(),
	clearShoppingList: vi.fn(),
	clearCompletedItems: vi.fn(),
}));
vi.mock("@/app/_services/quick-add-service", () => ({
	getQuickAddItems: vi.fn(),
	addQuickAddItem: vi.fn(),
	removeQuickAddItem: vi.fn(),
	changeQuickAddQuantity: vi.fn(),
	updateQuickAddItem: vi.fn(),
	addQuickAddToShoppingList: vi.fn(),
}));
vi.mock("@/app/_utils/logger", () => ({
	logError: vi.fn(),
	logRealtimeEvent: vi.fn(),
}));

const milk = {
	id: "milk",
	name: "Milk",
	quantity: 2,
	category: "dairy",
	note: "",
	completed: false,
	updatedAt: "version-1",
};
const bread = {
	id: "bread",
	name: "Bread",
	quantity: 1,
	category: "bakery",
	note: "",
	completed: true,
	updatedAt: "version-2",
};
const updatedMilk = { ...milk, quantity: 3 };
const renamedMilk = { ...milk, name: "Oat milk", category: "beverages" };

beforeEach(() => {
	vi.resetAllMocks();
	vi.useFakeTimers({
		toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"],
	});
	vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
	vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
	shopping.getShoppingList.mockResolvedValue([milk, bread]);
	quick.getQuickAddItems.mockResolvedValue([milk, bread]);
});

afterEach(() => {
	cleanup();
	vi.clearAllTimers();
	vi.useRealTimers();
});

async function flush() {
	await act(async () => {});
}

function setup(hook, overrides = {}) {
	const props = {
		supabase: createRealtimeClient(),
		orgId: "org-a",
		activeListId: "list-a",
		activeListTitle: "Weekly groceries",
		userId: "user-a",
		canDeleteItems: true,
		rememberCategoryPreference: vi.fn().mockResolvedValue(true),
		...overrides,
	};
	return {
		props,
		...renderHook(
			(input) => {
				const [toasts, setToasts] = useState([]);
				const page = hook({ setToasts, ...input });
				return { ...page, toasts };
			},
			{ initialProps: props },
		),
	};
}

async function action(callback, expected = true) {
	await act(async () => {
		expect(await callback()).toBe(expected);
	});
}

function expectToast(result, title, type = "success") {
	expect(result.current.toasts[0]).toMatchObject({ title, type });
}

describe("useShoppingListPage", () => {
	it("loads the selected household list and derives completion counts", async () => {
		const { result, props } = setup(useShoppingListPage);
		await flush();
		expect(shopping.getShoppingList).toHaveBeenCalledWith(
			props.supabase,
			"list-a",
			"org-a",
		);
		expect(result.current).toMatchObject({
			isReady: true,
			items: [milk, bread],
			completedCount: 1,
			remainingCount: 1,
			hasCompletedItems: true,
			showActionGroup: true,
		});
		const [channel] = props.supabase.getChannels();
		expect(props.supabase.channel).toHaveBeenCalledWith("bastet:items:org-a", {
			config: { private: true },
		});
		expect(channel.on).toHaveBeenCalledWith(
			"broadcast",
			{ event: "changed" },
			expect.any(Function),
		);
	});

	it("adds an item to the active list and refreshes the collection", async () => {
		const { result, props } = setup(useShoppingListPage);
		await flush();
		const apple = { ...milk, id: "apple", name: "Apple", category: "produce" };
		shopping.addItem.mockResolvedValue(apple);
		shopping.getShoppingList.mockResolvedValue([milk, bread, apple]);
		await action(() => result.current.handleAddItem(apple));
		expect(shopping.addItem).toHaveBeenCalledWith(
			props.supabase,
			"org-a",
			"list-a",
			apple,
		);
		expect(result.current.items).toEqual([milk, bread, apple]);
		expectToast(result, "Item added");
	});

	it("reports a quantity update when an addition merges an existing item", async () => {
		const { result } = setup(useShoppingListPage);
		await flush();
		shopping.addItem.mockResolvedValue(updatedMilk);
		shopping.getShoppingList.mockResolvedValue([updatedMilk, bread]);
		await action(() => result.current.handleAddItem(milk));
		expectToast(result, "Quantity updated");
		expect(result.current.items[0]).toEqual(updatedMilk);
	});

	it("does not allow additions without an active collection", async () => {
		const { result } = setup(useShoppingListPage, { activeListId: null });
		await flush();
		await action(() => result.current.handleAddItem(milk), false);
		expect(shopping.addItem).not.toHaveBeenCalled();
	});

	it("refreshes completion counts after a status change", async () => {
		const { result, props } = setup(useShoppingListPage);
		await flush();
		shopping.getShoppingList.mockResolvedValue([
			{ ...milk, completed: true },
			bread,
		]);
		await action(() => result.current.handleItemStatusChange(milk.id, true));
		expect(shopping.updateItemStatus).toHaveBeenCalledWith(
			props.supabase,
			milk.id,
			true,
		);
		expect(result.current.completedCount).toBe(2);
		expect(result.current.remainingCount).toBe(0);
	});

	it("keeps the same-row reservation until the post-write read completes", async () => {
		const { result, props } = setup(useShoppingListPage);
		await flush();
		const read = deferred();
		shopping.changeItemQuantity.mockResolvedValue(updatedMilk);
		shopping.getShoppingList.mockReturnValue(read.promise);
		let pending;
		act(() => {
			pending = result.current.handleChangeQuantity(milk, 1);
		});
		await flush();
		expect(result.current.pendingOperationFor(milk.id)).toBe("quantity");
		await action(
			() => result.current.handleItemStatusChange(milk.id, true),
			false,
		);
		expect(shopping.updateItemStatus).not.toHaveBeenCalled();
		await act(async () => {
			read.resolve([updatedMilk, bread]);
			expect(await pending).toBe(true);
		});
		expect(shopping.changeItemQuantity).toHaveBeenCalledWith(
			props.supabase,
			milk.id,
			1,
		);
		expect(result.current.hasPendingOperations).toBe(false);
		expect(result.current.items[0]).toEqual(updatedMilk);
	});

	it("rejects member deletion and both bulk-clear operations before writing", async () => {
		const { result } = setup(useShoppingListPage, { canDeleteItems: false });
		await flush();
		await action(() => result.current.handleRemoveItem(milk), false);
		await action(() => result.current.handleClearShoppingList(), false);
		await action(() => result.current.handleClearCompleted(), false);
		expect(shopping.removeItem).not.toHaveBeenCalled();
		expect(shopping.clearShoppingList).not.toHaveBeenCalled();
		expect(shopping.clearCompletedItems).not.toHaveBeenCalled();
		expectToast(result, "Administrator access required", "warning");
	});

	it("allows an administrator to delete and refresh a grocery item", async () => {
		const { result, props } = setup(useShoppingListPage);
		await flush();
		shopping.getShoppingList.mockResolvedValue([bread]);
		await action(() => result.current.handleRemoveItem(milk));
		expect(shopping.removeItem).toHaveBeenCalledWith(props.supabase, milk.id);
		expect(result.current.items).toEqual([bread]);
		expectToast(result, "Item deleted");
	});

	it("forwards the edit version and remembers a changed category or name", async () => {
		const { result, props } = setup(useShoppingListPage);
		await flush();
		shopping.updateItem.mockResolvedValue(renamedMilk);
		shopping.getShoppingList.mockResolvedValue([renamedMilk, bread]);
		await action(() =>
			result.current.handleUpdateItem(milk.id, renamedMilk, milk.updatedAt),
		);
		expect(shopping.updateItem).toHaveBeenCalledWith(
			props.supabase,
			milk.id,
			renamedMilk,
			milk.updatedAt,
		);
		expect(props.rememberCategoryPreference).toHaveBeenCalledWith({
			name: renamedMilk.name,
			category: renamedMilk.category,
			force: true,
		});
		expectToast(result, "Item updated");
	});

	it("does not remember categories for quantity-only edits", async () => {
		const { result, props } = setup(useShoppingListPage);
		await flush();
		shopping.updateItem.mockResolvedValue(updatedMilk);
		await action(() =>
			result.current.handleUpdateItem(milk.id, updatedMilk, milk.updatedAt),
		);
		expect(props.rememberCategoryPreference).not.toHaveBeenCalled();
	});

	it("clears an entire list and updates its derived state", async () => {
		const { result, props } = setup(useShoppingListPage);
		await flush();
		shopping.clearShoppingList.mockResolvedValue([milk.id, bread.id]);
		shopping.getShoppingList.mockResolvedValue([]);
		await action(() => result.current.handleClearShoppingList());
		expect(shopping.clearShoppingList).toHaveBeenCalledWith(
			props.supabase,
			"list-a",
		);
		expect(result.current).toMatchObject({
			items: [],
			remainingCount: 0,
			completedCount: 0,
			showActionGroup: false,
		});
		expectToast(result, "Shopping list cleared");
	});

	it.each([
		[0, "No checked items to clear", "info"],
		[1, "Checked items cleared", "success"],
	])(
		"handles a checked-item deletion count of %i",
		async (count, title, type) => {
			const { result, props } = setup(useShoppingListPage);
			await flush();
			shopping.clearCompletedItems.mockResolvedValue(count);
			shopping.getShoppingList.mockResolvedValue([milk]);
			await action(() => result.current.handleClearCompleted());
			expect(shopping.clearCompletedItems).toHaveBeenCalledWith(
				props.supabase,
				"list-a",
			);
			expectToast(result, title, type);
			expect(result.current.hasCompletedItems).toBe(false);
		},
	);

	it("shows a safe quantity-limit error and releases the reservation", async () => {
		const { result } = setup(useShoppingListPage);
		await flush();
		const error = { code: "P0001", message: "Quantity cannot exceed 99." };
		shopping.changeItemQuantity.mockRejectedValue(error);
		await action(() => result.current.handleChangeQuantity(milk, 1), false);
		expectToast(result, "Couldn't update quantity", "error");
		expect(result.current.toasts[0].message).toBe(error.message);
		expect(logError).toHaveBeenCalledWith("items.changeQuantity", error);
		expect(result.current.hasPendingOperations).toBe(false);
	});

	it("does not publish an obsolete mutation result after changing lists", async () => {
		const { result, props, rerender } = setup(useShoppingListPage);
		await flush();
		const write = deferred();
		shopping.addItem.mockReturnValue(write.promise);
		let pending;
		act(() => {
			pending = result.current.handleAddItem(milk);
		});
		shopping.getShoppingList.mockResolvedValue([bread]);
		rerender({ ...props, activeListId: "list-b" });
		await flush();
		await act(async () => {
			write.resolve(updatedMilk);
			expect(await pending).toBe(false);
		});
		expect(result.current.items).toEqual([bread]);
		expect(result.current.toasts).toEqual([]);
		expect(result.current.hasPendingOperations).toBe(false);
	});
});

describe("useQuickAddPage", () => {
	it("loads the user's collection without a dedicated Realtime channel", async () => {
		const { result, props } = setup(useQuickAddPage);
		await flush();
		expect(quick.getQuickAddItems).toHaveBeenCalledWith(
			props.supabase,
			"user-a",
		);
		expect(result.current.items).toEqual([milk, bread]);
		expect(props.supabase.channel).not.toHaveBeenCalled();
	});

	it.each([
		["created", "Quick add saved"],
		["updated", "Quick add updated"],
	])("refreshes after a %s Quick Add", async (kind, title) => {
		const { result, props } = setup(useQuickAddPage);
		await flush();
		quick.addQuickAddItem.mockResolvedValue({ ...updatedMilk, action: kind });
		quick.getQuickAddItems.mockResolvedValue([updatedMilk, bread]);
		await action(() => result.current.handleAddItem(milk));
		expect(quick.addQuickAddItem).toHaveBeenCalledWith(props.supabase, milk);
		expect(result.current.items[0]).toEqual(updatedMilk);
		expectToast(result, title);
	});

	it("sends to the newly selected shopping list without refreshing unchanged Quick Adds", async () => {
		const { result, props, rerender } = setup(useQuickAddPage);
		await flush();
		rerender({ ...props, activeListId: "list-b", activeListTitle: "Weekend" });
		await flush();
		quick.getQuickAddItems.mockClear();
		quick.addQuickAddToShoppingList.mockResolvedValue(updatedMilk);
		await action(() => result.current.handleAddToShoppingList(milk));
		expect(quick.addQuickAddToShoppingList).toHaveBeenCalledWith(
			props.supabase,
			milk.id,
			"list-b",
		);
		expect(quick.getQuickAddItems).not.toHaveBeenCalled();
		expect(result.current.items).toEqual([milk, bread]);
		expect(result.current.toasts[0]).toMatchObject({
			title: "Sent to shopping list",
			message: "Milk was added to Weekend.",
		});
	});

	it("does not send when no shopping list is selected", async () => {
		const { result } = setup(useQuickAddPage, { activeListId: null });
		await flush();
		await action(() => result.current.handleAddToShoppingList(milk), false);
		expect(quick.addQuickAddToShoppingList).not.toHaveBeenCalled();
		expectToast(result, "No shopping list selected", "warning");
	});

	it("blocks a second send while the first send is pending", async () => {
		const { result } = setup(useQuickAddPage);
		await flush();
		const write = deferred();
		quick.addQuickAddToShoppingList.mockReturnValue(write.promise);
		let pending;
		act(() => {
			pending = result.current.handleAddToShoppingList(milk);
		});
		expect(result.current.pendingOperationFor(milk.id)).toBe("send");
		await action(() => result.current.handleAddToShoppingList(milk), false);
		expect(quick.addQuickAddToShoppingList).toHaveBeenCalledTimes(1);
		await act(async () => {
			write.resolve(updatedMilk);
			expect(await pending).toBe(true);
		});
		expect(result.current.hasPendingOperations).toBe(false);
	});

	it("reports a safe transfer error and permits a retry", async () => {
		const { result } = setup(useQuickAddPage);
		await flush();
		const error = {
			code: "P0001",
			message: "Shopping item combined quantity exceeds 99.",
		};
		quick.addQuickAddToShoppingList
			.mockRejectedValueOnce(error)
			.mockResolvedValue(updatedMilk);
		await action(() => result.current.handleAddToShoppingList(milk), false);
		expectToast(result, "Couldn't send item", "error");
		expect(result.current.toasts[0].message).toContain(
			"exceed the maximum of 99",
		);
		expect(logError).toHaveBeenCalledWith("quickAdds.sendToList", error);
		await action(() => result.current.handleAddToShoppingList(milk));
		expectToast(result, "Sent to shopping list");
	});

	it("deletes a personal Quick Add and refreshes the collection", async () => {
		const { result, props } = setup(useQuickAddPage);
		await flush();
		quick.getQuickAddItems.mockResolvedValue([bread]);
		await action(() => result.current.handleRemoveItem(milk));
		expect(quick.removeQuickAddItem).toHaveBeenCalledWith(
			props.supabase,
			milk.id,
		);
		expect(result.current.items).toEqual([bread]);
		expectToast(result, "Quick add deleted");
	});

	it("updates a Quick Add quantity and refreshes its displayed value", async () => {
		const { result, props } = setup(useQuickAddPage);
		await flush();
		quick.changeQuickAddQuantity.mockResolvedValue(updatedMilk);
		quick.getQuickAddItems.mockResolvedValue([updatedMilk, bread]);
		await action(() => result.current.handleChangeQuantity(milk, 1));
		expect(quick.changeQuickAddQuantity).toHaveBeenCalledWith(
			props.supabase,
			milk.id,
			1,
		);
		expect(result.current.items[0].quantity).toBe(3);
		expectToast(result, "Quantity updated");
	});

	it("forwards the original edit version and remembers a changed category", async () => {
		const { result, props } = setup(useQuickAddPage);
		await flush();
		quick.updateQuickAddItem.mockResolvedValue(renamedMilk);
		await action(() =>
			result.current.handleUpdateQuickAddItem(
				milk.id,
				renamedMilk,
				milk.updatedAt,
			),
		);
		expect(quick.updateQuickAddItem).toHaveBeenCalledWith(
			props.supabase,
			milk.id,
			renamedMilk,
			milk.updatedAt,
		);
		expect(props.rememberCategoryPreference).toHaveBeenCalledWith({
			name: renamedMilk.name,
			category: renamedMilk.category,
			force: true,
		});
	});

	it("does not remember a category after a quantity-only edit", async () => {
		const { result, props } = setup(useQuickAddPage);
		await flush();
		quick.updateQuickAddItem.mockResolvedValue(updatedMilk);
		await action(() =>
			result.current.handleUpdateQuickAddItem(
				milk.id,
				updatedMilk,
				milk.updatedAt,
			),
		);
		expect(props.rememberCategoryPreference).not.toHaveBeenCalled();
	});

	it("does not publish a completed send after the user changes", async () => {
		const { result, props, rerender } = setup(useQuickAddPage);
		await flush();
		const write = deferred();
		quick.addQuickAddToShoppingList.mockReturnValue(write.promise);
		let pending;
		act(() => {
			pending = result.current.handleAddToShoppingList(milk);
		});
		quick.getQuickAddItems.mockResolvedValue([bread]);
		rerender({ ...props, userId: "user-b" });
		await flush();
		await act(async () => {
			write.resolve(updatedMilk);
			expect(await pending).toBe(false);
		});
		expect(result.current.items).toEqual([bread]);
		expect(result.current.toasts).toEqual([]);
	});
});
