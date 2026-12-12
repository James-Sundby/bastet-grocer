// @vitest-environment jsdom
import "../setup.js";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useItemCategoryPreferences } from "@/app/_hooks/useItemCategoryPreferences";
import {
	getItemCategoryPreferences,
	upsertItemCategoryPreference,
} from "@/app/_services/item-category-preference-service";
import { logError } from "@/app/_utils/logger";
import { createRealtimeClient, deferred } from "../helpers/collectionFixtures";

vi.mock("@/app/_services/item-category-preference-service", () => ({
	getItemCategoryPreferences: vi.fn(),
	upsertItemCategoryPreference: vi.fn(),
}));
vi.mock("@/app/_utils/logger", () => ({
	logError: vi.fn(),
	logRealtimeEvent: vi.fn(),
}));

const preference = { nameKey: "milk", category: "beverages" };

beforeEach(() => {
	vi.resetAllMocks();
	vi.useFakeTimers({
		toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"],
	});
	vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
	vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
	getItemCategoryPreferences.mockResolvedValue([preference]);
});

afterEach(() => {
	cleanup();
	vi.clearAllTimers();
	vi.useRealTimers();
});

function setup(overrides = {}) {
	const props = {
		supabase: createRealtimeClient(),
		orgId: "org-a",
		canManageCategoryPreferences: true,
		...overrides,
	};
	return {
		props,
		...renderHook(useItemCategoryPreferences, { initialProps: props }),
	};
}

async function flush() {
	await act(async () => {});
}

async function remember(result, input, expected) {
	await act(async () => {
		expect(await result.current.rememberCategory(input)).toBe(expected);
	});
}

describe("useItemCategoryPreferences", () => {
	it("loads household preferences and gives them priority over keywords", async () => {
		const { result, props } = setup();
		await flush();
		expect(getItemCategoryPreferences).toHaveBeenCalledWith(
			props.supabase,
			"org-a",
		);
		expect(result.current.status).toBe("success");
		expect(result.current.suggestCategory("  MILK  ")).toMatchObject({
			category: "beverages",
			source: "preference",
		});
		expect(result.current.suggestCategory("cheese")).toMatchObject({
			category: "dairy",
			source: "keyword",
		});
		expect(result.current.suggestCategory("zzzzunknown")).toMatchObject({
			category: "other",
			source: "fallback",
		});
		expect(props.supabase.channel).not.toHaveBeenCalled();
	});

	it("allows members to read but not remember preferences", async () => {
		const { result } = setup({ canManageCategoryPreferences: false });
		await flush();
		expect(result.current.suggestCategory("milk").category).toBe("beverages");
		await remember(
			result,
			{ name: "milk", category: "dairy", force: true },
			false,
		);
		expect(upsertItemCategoryPreference).not.toHaveBeenCalled();
	});

	it("does not load or write preferences without a household", async () => {
		const { result } = setup({ orgId: null });
		await flush();
		expect(result.current.status).toBe("idle");
		await remember(
			result,
			{ name: "milk", category: "beverages", force: true },
			false,
		);
		expect(getItemCategoryPreferences).not.toHaveBeenCalled();
		expect(upsertItemCategoryPreference).not.toHaveBeenCalled();
	});

	it.each([null, "", "   ", 123])(
		"rejects a malformed preference name (%s)",
		async (name) => {
			const { result } = setup();
			await flush();
			await remember(result, { name, category: "dairy", force: true }, false);
			expect(upsertItemCategoryPreference).not.toHaveBeenCalled();
		},
	);

	it("rejects an unknown category", async () => {
		const { result } = setup();
		await flush();
		await remember(
			result,
			{ name: "milk", category: "not-a-category", force: true },
			false,
		);
		expect(upsertItemCategoryPreference).not.toHaveBeenCalled();
	});

	it("does not save an automatic suggestion or an unchanged preference", async () => {
		const { result } = setup();
		await flush();
		await remember(result, { name: "milk", category: "dairy" }, false);
		await remember(
			result,
			{ name: "milk", category: "beverages", wasManuallySelected: true },
			false,
		);
		expect(upsertItemCategoryPreference).not.toHaveBeenCalled();
	});

	it.each([{ wasManuallySelected: true }, { force: true }])(
		"refreshes the preference map after an authorized override (%j)",
		async (selection) => {
			const { result, props } = setup();
			await flush();
			getItemCategoryPreferences.mockResolvedValue([
				{ nameKey: "milk", category: "dairy" },
			]);
			await remember(
				result,
				{ name: "Milk", category: "dairy", ...selection },
				true,
			);
			expect(upsertItemCategoryPreference).toHaveBeenCalledWith(
				props.supabase,
				"org-a",
				"Milk",
				"dairy",
			);
			expect(result.current.suggestCategory("milk")).toMatchObject({
				category: "dairy",
				source: "preference",
			});
		},
	);

	it("retains the existing preference when a save fails", async () => {
		const { result } = setup();
		await flush();
		const error = new Error("write failed");
		upsertItemCategoryPreference.mockRejectedValue(error);
		await remember(
			result,
			{ name: "milk", category: "dairy", force: true },
			false,
		);
		expect(logError).toHaveBeenCalledWith("categoryPreferences.upsert", error);
		expect(result.current.suggestCategory("milk").category).toBe("beverages");
	});

	it("polls for changed preferences every 60 seconds", async () => {
		const { result } = setup();
		await flush();
		getItemCategoryPreferences.mockResolvedValue([
			{ nameKey: "milk", category: "dairy" },
		]);
		await act(async () => vi.advanceTimersByTimeAsync(59999));
		expect(result.current.suggestCategory("milk").category).toBe("beverages");
		await act(async () => vi.advanceTimersByTimeAsync(1));
		expect(result.current.suggestCategory("milk").category).toBe("dairy");
	});

	it("discards previous household preferences while the new household loads", async () => {
		const { result, props, rerender } = setup();
		await flush();
		const read = deferred();
		getItemCategoryPreferences.mockReturnValue(read.promise);
		rerender({ ...props, orgId: "org-b" });
		expect(result.current.status).toBe("loading");
		expect(result.current.suggestCategory("milk")).toMatchObject({
			category: "dairy",
			source: "keyword",
		});
		await flush();
		await act(async () =>
			read.resolve([{ nameKey: "milk", category: "other" }]),
		);
		expect(result.current.suggestCategory("milk")).toMatchObject({
			category: "other",
			source: "preference",
		});
	});

	it("does not report a previous household write as current after switching", async () => {
		const { result, props, rerender } = setup();
		await flush();
		const write = deferred();
		upsertItemCategoryPreference.mockReturnValue(write.promise);
		let pending;
		act(() => {
			pending = result.current.rememberCategory({
				name: "milk",
				category: "dairy",
				force: true,
			});
		});
		getItemCategoryPreferences.mockResolvedValue([]);
		rerender({ ...props, orgId: "org-b" });
		await flush();
		await act(async () => {
			write.resolve();
			expect(await pending).toBe(false);
		});
		expect(result.current.suggestCategory("milk")).toMatchObject({
			category: "dairy",
			source: "keyword",
		});
	});
});
