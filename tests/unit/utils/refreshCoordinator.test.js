import { setImmediate as nextTurn } from "node:timers/promises";
import { describe, expect, it, vi } from "vitest";
import { createRefreshCoordinator } from "@/app/_utils/refreshCoordinator";

function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

function setup() {
	const reads = [];
	const load = vi.fn(() => {
		const read = deferred();
		reads.push(read);
		return read.promise;
	});
	const onSuccess = vi.fn();
	const onError = vi.fn();
	const coordinator = createRefreshCoordinator({ load, onSuccess, onError });
	return { coordinator, reads, load, onSuccess, onError };
}

const oldRows = [{ id: "old" }];
const newRows = [{ id: "new" }];

describe("createRefreshCoordinator", () => {
	it("loads rows and resolves a refresh with the same rows", async () => {
		const { coordinator, reads, load, onSuccess, onError } = setup();
		const result = coordinator.refresh();
		await nextTurn();
		expect(load).toHaveBeenCalledTimes(1);
		reads[0].resolve(newRows);
		expect(await result).toBe(newRows);
		expect(onSuccess).toHaveBeenCalledWith(newRows);
		expect(onError).not.toHaveBeenCalled();
	});

	it("coalesces simultaneous refresh requests into one read", async () => {
		const { coordinator, reads, load, onSuccess } = setup();
		const first = coordinator.refresh();
		const second = coordinator.refresh();
		coordinator.invalidate();
		await nextTurn();
		expect(load).toHaveBeenCalledTimes(1);
		reads[0].resolve(newRows);
		expect(await Promise.all([first, second])).toEqual([newRows, newRows]);
		expect(onSuccess).toHaveBeenCalledTimes(1);
	});

	it("discards a stale response and reloads after invalidation", async () => {
		const { coordinator, reads, load, onSuccess } = setup();
		const first = coordinator.refresh();
		await nextTurn();
		const second = coordinator.refresh();
		await nextTurn();
		expect(load).toHaveBeenCalledTimes(1);
		reads[0].resolve(oldRows);
		await nextTurn();
		expect(onSuccess).not.toHaveBeenCalled();
		expect(load).toHaveBeenCalledTimes(2);
		reads[1].resolve(newRows);
		expect(await Promise.all([first, second])).toEqual([newRows, newRows]);
		expect(onSuccess).toHaveBeenCalledTimes(1);
		expect(onSuccess).toHaveBeenCalledWith(newRows);
	});

	it("ignores stale read errors and completes the newer refresh", async () => {
		const { coordinator, reads, onError, onSuccess } = setup();
		const result = coordinator.refresh();
		await nextTurn();
		coordinator.invalidate();
		reads[0].reject(new Error("Stale error"));
		await nextTurn();
		expect(onError).not.toHaveBeenCalled();
		reads[1].resolve(newRows);
		expect(await result).toBe(newRows);
		expect(onSuccess).toHaveBeenCalledWith(newRows);
	});

	it("reports a current read failure and allows a later refresh", async () => {
		const { coordinator, reads, onError, onSuccess } = setup();
		const error = new Error("Read failed");
		const failed = coordinator.refresh();
		await nextTurn();
		reads[0].reject(error);
		expect(await failed).toBeNull();
		expect(onError).toHaveBeenCalledWith(error);
		expect(onSuccess).not.toHaveBeenCalled();
		const retry = coordinator.refresh();
		await nextTurn();
		reads[1].resolve(newRows);
		expect(await retry).toBe(newRows);
		expect(onSuccess).toHaveBeenCalledWith(newRows);
	});

	it("polls while idle but does not queue extra reads while busy", async () => {
		const { coordinator, reads, load, onSuccess } = setup();
		coordinator.poll();
		coordinator.poll();
		await nextTurn();
		coordinator.poll();
		coordinator.poll();
		reads[0].resolve(newRows);
		await nextTurn();
		expect(load).toHaveBeenCalledTimes(1);
		expect(onSuccess).toHaveBeenCalledTimes(1);
		coordinator.poll();
		await nextTurn();
		expect(load).toHaveBeenCalledTimes(2);
		reads[1].resolve(newRows);
		await nextTurn();
	});

	it("waits for a mutation before reloading", async () => {
		const { coordinator, reads, load } = setup();
		const write = deferred();
		const mutation = coordinator.mutate(() => write.promise);
		coordinator.poll();
		const refresh = coordinator.refresh();
		await nextTurn();
		expect(load).not.toHaveBeenCalled();
		write.resolve("saved");
		await nextTurn();
		expect(load).toHaveBeenCalledTimes(1);
		reads[0].resolve(newRows);
		expect(await mutation).toEqual({ value: "saved", rows: newRows });
		expect(await refresh).toBe(newRows);
	});

	it("invalidates an in-flight read when a write begins", async () => {
		const { coordinator, reads, load, onSuccess } = setup();
		const refresh = coordinator.refresh();
		await nextTurn();
		const write = deferred();
		const mutation = coordinator.mutate(() => write.promise);
		reads[0].resolve(oldRows);
		await nextTurn();
		expect(onSuccess).not.toHaveBeenCalled();
		expect(load).toHaveBeenCalledTimes(1);
		write.resolve("saved");
		await nextTurn();
		reads[1].resolve(newRows);
		expect(await refresh).toBe(newRows);
		expect(await mutation).toEqual({ value: "saved", rows: newRows });
		expect(onSuccess).toHaveBeenCalledTimes(1);
	});

	it("waits for all concurrent writes before refreshing", async () => {
		const { coordinator, reads, load } = setup();
		const a = deferred();
		const b = deferred();
		const first = coordinator.mutate(() => a.promise);
		const second = coordinator.mutate(() => b.promise);
		a.resolve("first");
		await nextTurn();
		expect(load).not.toHaveBeenCalled();
		b.resolve("second");
		await nextTurn();
		expect(load).toHaveBeenCalledTimes(1);
		reads[0].resolve(newRows);
		expect(await Promise.all([first, second])).toEqual([
			{ value: "first", rows: newRows },
			{ value: "second", rows: newRows },
		]);
	});

	it("refreshes after a failed write and propagates the original error", async () => {
		const { coordinator, reads, load, onSuccess } = setup();
		const error = new Error("Write failed");
		const write = deferred();
		const mutation = coordinator.mutate(() => write.promise);
		const rejection = expect(mutation).rejects.toBe(error);
		write.reject(error);
		await nextTurn();
		expect(load).toHaveBeenCalledTimes(1);
		reads[0].resolve(newRows);
		await rejection;
		expect(onSuccess).toHaveBeenCalledWith(newRows);
	});

	it("returns the write result even when the following read fails", async () => {
		const { coordinator, reads, onError } = setup();
		const mutation = coordinator.mutate(() => Promise.resolve("saved"));
		await nextTurn();
		const error = new Error("Refresh failed");
		reads[0].reject(error);
		expect(await mutation).toEqual({ value: "saved", rows: null });
		expect(onError).toHaveBeenCalledWith(error);
	});

	it("cancels pending refreshes when disposed before loading", async () => {
		const { coordinator, load } = setup();
		const refresh = coordinator.refresh();
		coordinator.dispose();
		expect(await refresh).toBeNull();
		await nextTurn();
		expect(load).not.toHaveBeenCalled();
	});

	it("ignores a response from a disposed coordinator", async () => {
		const { coordinator, reads, load, onSuccess, onError } = setup();
		const refresh = coordinator.refresh();
		await nextTurn();
		const isCurrent = load.mock.calls[0][0];
		expect(isCurrent()).toBe(true);
		coordinator.dispose();
		expect(isCurrent()).toBe(false);
		expect(await refresh).toBeNull();
		reads[0].resolve(newRows);
		await nextTurn();
		expect(onSuccess).not.toHaveBeenCalled();
		expect(onError).not.toHaveBeenCalled();
	});

	it("does not accept new reads or writes after disposal", async () => {
		const { coordinator, load } = setup();
		const write = vi.fn();
		coordinator.dispose();
		coordinator.invalidate();
		coordinator.poll();
		expect(await coordinator.refresh()).toBeNull();
		await expect(coordinator.mutate(write)).rejects.toThrow(
			"This view is no longer active.",
		);
		await nextTurn();
		expect(load).not.toHaveBeenCalled();
		expect(write).not.toHaveBeenCalled();
	});
});
