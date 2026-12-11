import { describe, expect, it } from "vitest";
import { createPendingOperations } from "@/app/_utils/pendingOperations";
import { createRefreshCoordinator } from "@/app/_utils/refreshCoordinator";

function deferred() {
	let resolve;
	const promise = new Promise((res) => {
		resolve = res;
	});
	return { promise, resolve };
}

function setup() {
	const snapshots = [];
	const tracker = createPendingOperations((scopes) => snapshots.push(scopes));
	return { tracker, snapshots };
}

describe("createPendingOperations", () => {
	it("reserves a row synchronously before the action runs", async () => {
		const { tracker, snapshots } = setup();
		const result = await tracker.run("list", "milk", "send", () => {
			expect(snapshots.at(-1).get("list").get("milk")).toBe("send");
			return true;
		});
		expect(result).toBe(true);
		expect(snapshots.at(-1).size).toBe(0);
	});

	it("rejects repeated clicks without invoking the second action", async () => {
		const { tracker } = setup();
		const write = deferred();
		let calls = 0;
		const action = () => {
			calls += 1;
			return write.promise;
		};
		const first = tracker.run("list", "milk", "send", action);
		expect(await tracker.run("list", "milk", "send", action)).toBe(false);
		expect(calls).toBe(1);
		write.resolve(true);
		expect(await first).toBe(true);
	});

	it("prevents different actions overlapping on the same row", async () => {
		const { tracker } = setup();
		const write = deferred();
		const first = tracker.run("list", "milk", "status", () => write.promise);
		expect(await tracker.run("list", "milk", "quantity", () => true)).toBe(
			false,
		);
		expect(await tracker.run("list", "milk", "remove", () => true)).toBe(false);
		write.resolve(true);
		await first;
		expect(await tracker.run("list", "milk", "quantity", () => true)).toBe(
			true,
		);
	});

	it("allows different rows to remain in flight independently", async () => {
		const { tracker, snapshots } = setup();
		const milk = deferred();
		const bread = deferred();
		const first = tracker.run("list", "milk", "status", () => milk.promise);
		const second = tracker.run("list", "bread", "status", () => bread.promise);
		expect(snapshots.at(-1).get("list").size).toBe(2);
		milk.resolve(true);
		await first;
		expect(snapshots.at(-1).get("list").get("bread")).toBe("status");
		bread.resolve(true);
		await second;
		expect(snapshots.at(-1).size).toBe(0);
	});

	it("keeps scopes independent during list switches", async () => {
		const { tracker, snapshots } = setup();
		const write = deferred();
		const first = tracker.run("old", "milk", "status", () => write.promise);
		expect(await tracker.run("new", "milk", "status", () => true)).toBe(true);
		expect(snapshots.at(-1).get("old").get("milk")).toBe("status");
		write.resolve(true);
		await first;
		expect(snapshots.at(-1).size).toBe(0);
	});

	it("blocks row and collection writes during a bulk operation", async () => {
		const { tracker } = setup();
		const write = deferred();
		const first = tracker.run("list", null, "clear", () => write.promise);
		expect(await tracker.run("list", "milk", "status", () => true)).toBe(false);
		expect(await tracker.run("list", null, "add", () => true)).toBe(false);
		write.resolve(true);
		await first;
	});

	it("blocks a collection write while a row is pending", async () => {
		const { tracker } = setup();
		const write = deferred();
		const first = tracker.run("list", "milk", "quantity", () => write.promise);
		expect(await tracker.run("list", null, "clearCompleted", () => true)).toBe(
			false,
		);
		expect(await tracker.run("list", null, "add", () => true)).toBe(false);
		write.resolve(true);
		await first;
	});

	it("releases a reservation when an action returns false", async () => {
		const { tracker, snapshots } = setup();
		expect(await tracker.run("list", "milk", "update", () => false)).toBe(
			false,
		);
		expect(snapshots.at(-1).size).toBe(0);
		expect(await tracker.run("list", "milk", "update", () => true)).toBe(true);
	});

	it("releases a reservation when an action throws", async () => {
		const { tracker, snapshots } = setup();
		const failure = new Error("write failed");
		await expect(
			tracker.run("list", "milk", "update", () => {
				throw failure;
			}),
		).rejects.toBe(failure);
		expect(snapshots.at(-1).size).toBe(0);
	});

	it("does not mutate previously published snapshots", async () => {
		const { tracker, snapshots } = setup();
		await tracker.run("list", "milk", "send", () => true);
		expect(snapshots[0].get("list").get("milk")).toBe("send");
		expect(snapshots[1].size).toBe(0);
	});

	it("rejects operations without a valid scope", async () => {
		const { tracker, snapshots } = setup();
		expect(await tracker.run(null, "milk", "send", () => true)).toBe(false);
		expect(snapshots.length).toBe(0);
	});

	it("keeps the row reserved until the coordinator refresh completes", async () => {
		const { tracker } = setup();
		const read = deferred();
		const coordinator = createRefreshCoordinator({
			load: () => read.promise,
			onSuccess: () => {},
			onError: () => {},
		});
		const first = tracker.run("list", "milk", "status", () =>
			coordinator.mutate(() => true),
		);
		await Promise.resolve();
		expect(await tracker.run("list", "milk", "status", () => true)).toBe(false);
		read.resolve([]);
		expect((await first).value).toBe(true);
		expect(await tracker.run("list", "milk", "status", () => true)).toBe(true);
		coordinator.dispose();
	});
});
