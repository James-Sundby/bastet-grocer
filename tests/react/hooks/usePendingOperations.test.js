// @vitest-environment jsdom
import "../setup.js";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { usePendingOperations } from "@/app/_hooks/usePendingOperations";

function setup(scope = "list-a") {
	return renderHook(({ listId }) => usePendingOperations(listId), {
		initialProps: { listId: scope },
		reactStrictMode: true,
	});
}

// Leave the write unresolved while checking the intermediate rendered state.
function start(result, itemId, operation, action) {
	let pending;
	act(() => {
		pending = result.current.runPending(itemId, operation, action);
	});
	return pending;
}

async function finish(write, pending, value = true) {
	await act(async () => {
		write.resolve(value);
		await pending;
	});
}

describe("usePendingOperations", () => {
	it("starts idle", () => {
		const { result } = setup();
		expect(result.current.hasPendingOperations).toBe(false);
		expect(result.current.pendingOperationFor("milk")).toBeNull();
	});

	it("renders a pending row and releases it when the write finishes", async () => {
		const { result } = setup();
		const write = Promise.withResolvers();
		const pending = start(result, "milk", "quantity", () => write.promise);
		expect(result.current.hasPendingOperations).toBe(true);
		expect(result.current.pendingOperationFor("milk")).toBe("quantity");
		expect(result.current.pendingOperationFor("bread")).toBeNull();
		await finish(write, pending);
		expect(await pending).toBe(true);
		expect(result.current.hasPendingOperations).toBe(false);
		expect(result.current.pendingOperationFor("milk")).toBeNull();
	});

	it("blocks a duplicate action even before React renders the pending state", async () => {
		const { result } = setup();
		const write = Promise.withResolvers();
		const action = vi.fn(() => write.promise);
		const run = result.current.runPending;
		let first;
		let second;
		act(() => {
			first = run("milk", "quantity", action);
			second = run("milk", "remove", action);
		});
		expect(await second).toBe(false);
		expect(action).toHaveBeenCalledTimes(1);
		expect(result.current.pendingOperationFor("milk")).toBe("quantity");
		await finish(write, first);
		await act(async () => {
			expect(
				await result.current.runPending("milk", "remove", () => true),
			).toBe(true);
		});
		expect(result.current.hasPendingOperations).toBe(false);
	});

	it("tracks independent rows until each write completes", async () => {
		const { result } = setup();
		const milk = Promise.withResolvers();
		const bread = Promise.withResolvers();
		const first = start(result, "milk", "quantity", () => milk.promise);
		const second = start(result, "bread", "remove", () => bread.promise);
		expect(result.current.pendingOperationFor("milk")).toBe("quantity");
		expect(result.current.pendingOperationFor("bread")).toBe("remove");
		await finish(milk, first);
		expect(result.current.pendingOperationFor("milk")).toBeNull();
		expect(result.current.pendingOperationFor("bread")).toBe("remove");
		expect(result.current.hasPendingOperations).toBe(true);
		await finish(bread, second);
		expect(result.current.hasPendingOperations).toBe(false);
	});

	it("shows a collection reservation on every row and blocks conflicting writes", async () => {
		const { result } = setup();
		const write = Promise.withResolvers();
		const action = vi.fn(() => true);
		const pending = start(result, null, "clear", () => write.promise);
		expect(result.current.pendingOperationFor("milk")).toBe("clear");
		expect(result.current.pendingOperationFor("bread")).toBe("clear");
		expect(result.current.hasPendingOperations).toBe(true);
		await act(async () => {
			expect(await result.current.runPending("milk", "quantity", action)).toBe(
				false,
			);
			expect(await result.current.runPending(null, "add", action)).toBe(false);
		});
		expect(action).not.toHaveBeenCalled();
		await finish(write, pending);
		expect(result.current.pendingOperationFor("milk")).toBeNull();
		expect(result.current.hasPendingOperations).toBe(false);
	});

	it("blocks a collection-wide write while an individual row is pending", async () => {
		const { result } = setup();
		const write = Promise.withResolvers();
		const pending = start(result, "milk", "edit", () => write.promise);
		const action = vi.fn(() => true);
		await act(async () => {
			expect(await result.current.runPending(null, "add", action)).toBe(false);
		});
		expect(action).not.toHaveBeenCalled();
		await finish(write, pending);
	});

	it("keeps reservations isolated when the active shopping list changes", async () => {
		const { result, rerender } = setup();
		const firstWrite = Promise.withResolvers();
		const first = start(result, "milk", "edit", () => firstWrite.promise);
		rerender({ listId: "list-b" });
		expect(result.current.hasPendingOperations).toBe(false);
		const secondWrite = Promise.withResolvers();
		const second = start(result, "milk", "quantity", () => secondWrite.promise);
		rerender({ listId: "list-a" });
		expect(result.current.pendingOperationFor("milk")).toBe("edit");
		rerender({ listId: "list-b" });
		await finish(firstWrite, first);
		expect(result.current.pendingOperationFor("milk")).toBe("quantity");
		await finish(secondWrite, second);
		expect(result.current.hasPendingOperations).toBe(false);
	});

	it("releases the reservation after a rejected write and permits retry", async () => {
		const { result } = setup();
		const write = Promise.withResolvers();
		const pending = start(result, "milk", "edit", () => write.promise);
		const error = new Error("Test write failed");
		// Attach a rejection handler before rejecting the controlled promise.
		const outcome = pending.catch((reason) => reason);
		await act(async () => {
			write.reject(error);
			await outcome;
		});
		expect(await outcome).toBe(error);
		expect(result.current.hasPendingOperations).toBe(false);
		expect(result.current.pendingOperationFor("milk")).toBeNull();
		await act(async () => {
			expect(await result.current.runPending("milk", "edit", () => true)).toBe(
				true,
			);
		});
	});

	it("does not run writes without an active scope", async () => {
		const { result } = setup(null);
		const action = vi.fn(() => true);
		await act(async () => {
			expect(await result.current.runPending("milk", "edit", action)).toBe(
				false,
			);
		});
		expect(action).not.toHaveBeenCalled();
		expect(result.current.hasPendingOperations).toBe(false);
	});
});
