import { describe, expect, it } from "vitest";
import {
	getItemCategorySuggestion,
	isValidItemCategory,
	normalizeItemNameKey,
	suggestLocalCategory,
} from "@/app/_utils/itemCategory";
import { CATEGORIES } from "@/app/constants/categories";

const fallback = { category: "other", source: "fallback", matchedTerm: null };

describe("normalizeItemNameKey", () => {
	it.each([
		["  GREEN   Apples  ", "green apples"],
		["Green\t\nApples", "green apples"],
		["Green\u00a0Apples", "green apples"],
		["Café", "café"],
		["Ice-cream", "ice-cream"],
		["", ""],
		["   ", ""],
		[null, ""],
		[undefined, ""],
	])("normalizes %s to %s", (input, expected) => {
		expect(normalizeItemNameKey(input)).toBe(expected);
	});
});

describe("isValidItemCategory", () => {
	it("accepts every configured category", () => {
		for (const { value } of CATEGORIES) {
			expect(isValidItemCategory(value)).toBe(true);
		}
	});

	it.each(["unknown", "DAIRY", " dairy ", "", null, undefined])(
		"rejects noncanonical category %s",
		(category) => {
			expect(isValidItemCategory(category)).toBe(false);
		},
	);
});

describe("suggestLocalCategory", () => {
	it.each([
		["Milk", "dairy", "milk"],
		["  GREEN  APPLES  ", "produce", "apples"],
		["ICE-CREAM", "frozen foods", "ice cream"],
		["Crème soda", "beverages", "soda"],
		["Crèam soda", "beverages", "cream soda"],
		["deli turkey", "deli", "deli turkey"],
		["chicken broth", "dry goods", "chicken broth"],
		["apple sauce", "dry goods", "apple sauce"],
		["paper towels", "household", "paper towels"],
	])("classifies %s as %s", (name, category, matchedTerm) => {
		expect(suggestLocalCategory(name)).toEqual({
			category,
			source: "keyword",
			matchedTerm,
		});
	});

	it.each(["pineapple", "hamster", "eggcellent", "xyzzy", "", "   ", null])(
		"does not match a keyword inside an unrelated word: %s",
		(name) => {
			expect(suggestLocalCategory(name)).toBeNull();
		},
	);
});

describe("getItemCategorySuggestion", () => {
	it("prioritizes an exact remembered preference over keywords", () => {
		const preferences = new Map([["milk", "beverages"]]);
		expect(getItemCategorySuggestion("  MILK  ", preferences)).toEqual({
			category: "beverages",
			source: "preference",
			matchedTerm: null,
		});
	});

	it("uses a remembered preference for an item without a keyword", () => {
		const preferences = new Map([["xyzzy", "household"]]);
		expect(getItemCategorySuggestion("xyzzy", preferences)).toEqual({
			category: "household",
			source: "preference",
			matchedTerm: null,
		});
	});

	it("does not use a partial preference match", () => {
		const preferences = new Map([["milk", "beverages"]]);
		expect(getItemCategorySuggestion("Oat milk", preferences)).toEqual({
			category: "dairy",
			source: "keyword",
			matchedTerm: "oat milk",
		});
	});

	it("ignores an invalid preference and uses the keyword", () => {
		const preferences = new Map([["milk", "invalid"]]);
		expect(getItemCategorySuggestion("Milk", preferences)).toEqual({
			category: "dairy",
			source: "keyword",
			matchedTerm: "milk",
		});
	});

	it("falls back to other for an unknown name", () => {
		expect(getItemCategorySuggestion("xyzzy")).toEqual(fallback);
	});

	it("falls back to other for a blank name even if a blank preference exists", () => {
		expect(getItemCategorySuggestion(" ", new Map([["", "dairy"]]))).toEqual(
			fallback,
		);
	});

	it("does not modify the preference map", () => {
		const preferences = new Map([["milk", "beverages"]]);
		getItemCategorySuggestion("Milk", preferences);
		expect([...preferences]).toEqual([["milk", "beverages"]]);
	});
});

describe("non-text category inputs", () => {
	it.each([12, true, { name: "Milk" }, { value: ["Milk"] }])(
		"ignores malformed name %s",
		(value) => {
			const name = value?.value ?? value;
			expect(normalizeItemNameKey(name)).toBe("");
			expect(getItemCategorySuggestion(name)).toEqual(fallback);
		},
	);
});
