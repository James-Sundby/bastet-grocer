import { describe, expect, it } from "vitest";
import {
	compareItemCategories,
	compareItemNames,
} from "@/app/_utils/itemSorting";

describe("compareItemNames", () => {
	it("sorts item names alphabetically", () => {
		const items = [{ name: "Milk" }, { name: "Apples" }, { name: "Bread" }];
		expect(items.sort(compareItemNames).map((item) => item.name)).toEqual([
			"Apples",
			"Bread",
			"Milk",
		]);
	});

	it("compares names without case sensitivity", () => {
		expect(compareItemNames({ name: "MILK" }, { name: "milk" })).toBe(0);
	});

	it("compares accented names at base sensitivity", () => {
		expect(compareItemNames({ name: "Café" }, { name: "Cafe" })).toBe(0);
	});

	it("returns zero for identical names", () => {
		expect(compareItemNames({ name: "Bread" }, { name: "Bread" })).toBe(0);
	});
});

describe("compareItemCategories", () => {
	it("uses category order before item name", () => {
		const items = [
			{ name: "Apples", category: "produce" },
			{ name: "Milk", category: "dairy" },
			{ name: "Zucchini bread", category: "bakery" },
		];
		expect(
			items.sort(compareItemCategories).map((item) => item.category),
		).toEqual(["bakery", "dairy", "produce"]);
	});

	it("sorts alphabetically within a category", () => {
		const items = [
			{ name: "Milk", category: "dairy" },
			{ name: "butter", category: "dairy" },
			{ name: "Cheese", category: "dairy" },
		];
		expect(items.sort(compareItemCategories).map((item) => item.name)).toEqual([
			"butter",
			"Cheese",
			"Milk",
		]);
	});

	it("places unknown and missing categories after recognized categories", () => {
		const items = [
			{ name: "A", category: "unknown" },
			{ name: "B" },
			{ name: "Z", category: "other" },
			{ name: "Milk", category: "dairy" },
		];
		expect(items.sort(compareItemCategories).map((item) => item.name)).toEqual([
			"Milk",
			"Z",
			"A",
			"B",
		]);
	});

	it("returns zero for equivalent names in the same category", () => {
		expect(
			compareItemCategories(
				{ name: "Milk", category: "dairy" },
				{ name: "milk", category: "dairy" },
			),
		).toBe(0);
	});
});
