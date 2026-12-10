import { describe, expect, it } from "vitest";
import { normalizeItemFields } from "@/app/_utils/itemValidation";

function createItem(overrides = {}) {
	return {
		name: "Milk",
		quantity: 2,
		category: "dairy",
		note: "",
		...overrides,
	};
}

describe("normalizeItemFields", () => {
	describe("valid items", () => {
		it("normalizes a valid grocery item", () => {
			expect(normalizeItemFields(createItem())).toEqual({
				name: "Milk",
				name_key: "milk",
				quantity: 2,
				category: "dairy",
				note: "",
			});
		});

		it("trims whitespace from item fields", () => {
			const result = normalizeItemFields(
				createItem({
					name: "  Milk  ",
					category: "  dairy  ",
					note: "  Two percent  ",
				}),
			);

			expect(result).toEqual({
				name: "Milk",
				name_key: "milk",
				quantity: 2,
				category: "dairy",
				note: "Two percent",
			});
		});

		it("normalizes the name key without changing the display name", () => {
			const result = normalizeItemFields(
				createItem({
					name: "  Green   Apples  ",
					category: "produce",
				}),
			);

			expect(result.name).toBe("Green   Apples");
			expect(result.name_key).toBe("green apples");
		});

		it("converts numeric quantity strings to numbers", () => {
			const result = normalizeItemFields(createItem({ quantity: "5" }));

			expect(result.quantity).toBe(5);
		});

		it("normalizes uppercase categories", () => {
			const result = normalizeItemFields(createItem({ category: "DAIRY" }));

			expect(result.category).toBe("dairy");
		});

		it("does not modify the original item", () => {
			const item = createItem({
				name: "  Milk  ",
				quantity: "2",
				category: "DAIRY",
			});

			const original = structuredClone(item);

			normalizeItemFields(item);

			expect(item).toEqual(original);
		});
	});

	describe("name validation", () => {
		it.each(["", "   ", null, undefined])(
			"rejects missing or empty name %s",
			(name) => {
				expect(() => normalizeItemFields(createItem({ name }))).toThrow(
					"Item name is required.",
				);
			},
		);

		it("accepts a one-character name", () => {
			const result = normalizeItemFields(createItem({ name: "A" }));

			expect(result.name).toBe("A");
		});

		it("accepts a name containing exactly 50 characters", () => {
			const name = "a".repeat(50);

			expect(normalizeItemFields(createItem({ name })).name).toBe(name);
		});

		it("rejects a name exceeding 50 characters", () => {
			expect(() =>
				normalizeItemFields(createItem({ name: "a".repeat(51) })),
			).toThrow("Item name must be 50 characters or less.");
		});
	});

	describe("quantity validation", () => {
		it.each([1, 2, 50, 99])("accepts valid quantity %s", (quantity) => {
			expect(normalizeItemFields(createItem({ quantity })).quantity).toBe(
				quantity,
			);
		});

		it.each([
			0,
			-1,
			100,
			1.5,
			NaN,
			Infinity,
			"",
			"abc",
			"1.5",
			null,
			undefined,
		])("rejects invalid quantity %s", (quantity) => {
			expect(() => normalizeItemFields(createItem({ quantity }))).toThrow(
				"Quantity must be a whole number between 1 and 99.",
			);
		});
	});

	describe("category validation", () => {
		it.each(["dairy", "produce", "frozen foods", "dry goods", "other"])(
			"accepts valid category %s",
			(category) => {
				expect(normalizeItemFields(createItem({ category })).category).toBe(
					category,
				);
			},
		);

		it.each(["", "   ", null, undefined])(
			"rejects missing category %s",
			(category) => {
				expect(() => normalizeItemFields(createItem({ category }))).toThrow(
					"Category is required.",
				);
			},
		);

		it.each(["invalid", "electronics", "unknown"])(
			"rejects unsupported category %s",
			(category) => {
				expect(() => normalizeItemFields(createItem({ category }))).toThrow(
					"Invalid category.",
				);
			},
		);
	});

	describe("note validation", () => {
		it.each(["", "   ", null, undefined])(
			"normalizes an empty note %s",
			(note) => {
				expect(normalizeItemFields(createItem({ note })).note).toBe("");
			},
		);

		it("accepts a note containing exactly 120 characters", () => {
			const note = "a".repeat(120);

			expect(normalizeItemFields(createItem({ note })).note).toBe(note);
		});

		it("rejects a note exceeding 120 characters", () => {
			expect(() =>
				normalizeItemFields(createItem({ note: "a".repeat(121) })),
			).toThrow("Note must be 120 characters or less.");
		});
	});
});
