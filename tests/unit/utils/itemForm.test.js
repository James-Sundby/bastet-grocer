import { describe, expect, it, vi } from "vitest";
import {
	createItemDraft,
	getItemFormValue,
	resetSubmittedDraft,
	resolveDraftCategory,
} from "@/app/_utils/itemForm";

const milkSuggestion = {
	category: "dairy",
	source: "keyword",
	matchedTerm: "milk",
};

describe("createItemDraft", () => {
	it("creates a blank draft with a quantity of one", () => {
		expect(createItemDraft()).toEqual({
			name: "",
			quantity: 1,
			categoryOverride: null,
			note: "",
		});
	});

	it("copies editable fields from an existing item", () => {
		expect(
			createItemDraft({
				id: "item-1",
				name: "Milk",
				quantity: 3,
				category: "dairy",
				note: "2%",
				completed: true,
			}),
		).toEqual({
			name: "Milk",
			quantity: 3,
			categoryOverride: "dairy",
			note: "2%",
		});
	});

	it("uses defaults for missing or null fields", () => {
		expect(createItemDraft({ name: null, quantity: null })).toEqual(
			createItemDraft(),
		);
	});
});

describe("resolveDraftCategory", () => {
	it("uses a suggestion for a new named item", () => {
		const suggest = vi.fn(() => milkSuggestion);
		const draft = { ...createItemDraft(), name: "Milk" };
		expect(resolveDraftCategory(draft, suggest)).toEqual({
			category: "dairy",
			automaticCategory: "dairy",
			suggestion: milkSuggestion,
			isAutomatic: true,
		});
		expect(suggest).toHaveBeenCalledWith("Milk");
	});

	it("honours a manual category override", () => {
		const draft = {
			...createItemDraft(),
			name: "Milk",
			categoryOverride: "beverages",
		};
		expect(resolveDraftCategory(draft, () => milkSuggestion)).toEqual({
			category: "beverages",
			automaticCategory: "dairy",
			suggestion: milkSuggestion,
			isAutomatic: false,
		});
	});

	it("does not request a suggestion for a blank name", () => {
		const suggest = vi.fn(() => milkSuggestion);
		expect(
			resolveDraftCategory({ ...createItemDraft(), name: "  " }, suggest),
		).toEqual({
			category: "other",
			automaticCategory: "other",
			suggestion: null,
			isAutomatic: true,
		});
		expect(suggest).not.toHaveBeenCalled();
	});

	it("falls back to other when no suggestion is available", () => {
		const draft = { ...createItemDraft(), name: "Unknown item" };
		expect(resolveDraftCategory(draft, () => null).category).toBe("other");
		expect(resolveDraftCategory(draft).category).toBe("other");
	});

	it("preserves the selected category while editing", () => {
		const suggest = vi.fn(() => milkSuggestion);
		const draft = createItemDraft({ name: "Milk", category: "beverages" });
		expect(resolveDraftCategory(draft, suggest, true)).toEqual({
			category: "beverages",
			automaticCategory: "other",
			suggestion: null,
			isAutomatic: false,
		});
		expect(suggest).not.toHaveBeenCalled();
	});
});

describe("getItemFormValue", () => {
	it("returns only normalized form fields", () => {
		const draft = {
			name: "  Milk  ",
			quantity: "3",
			categoryOverride: "other",
			note: "  2%  ",
		};
		expect(getItemFormValue(draft, " DAIRY ")).toEqual({
			name: "Milk",
			quantity: 3,
			category: "dairy",
			note: "2%",
		});
	});

	it("returns null for a blank draft", () => {
		expect(getItemFormValue(createItemDraft(), "other")).toBeNull();
	});

	it("returns null for an invalid quantity", () => {
		expect(
			getItemFormValue(
				{ ...createItemDraft(), name: "Milk", quantity: 100 },
				"dairy",
			),
		).toBeNull();
	});

	it("returns null for an unsupported category", () => {
		expect(
			getItemFormValue({ ...createItemDraft(), name: "Milk" }, "unknown"),
		).toBeNull();
	});

	it("does not mutate the draft", () => {
		const draft = Object.freeze({ ...createItemDraft(), name: "  Milk  " });
		expect(getItemFormValue(draft, "dairy").name).toBe("Milk");
		expect(draft.name).toBe("  Milk  ");
	});
});

describe("resetSubmittedDraft", () => {
	it("resets the draft if it has not changed since submission", () => {
		const submitted = { ...createItemDraft(), name: "Milk" };
		expect(resetSubmittedDraft(submitted, submitted)).toEqual(
			createItemDraft(),
		);
	});

	it("preserves new input entered during submission", () => {
		const submitted = { ...createItemDraft(), name: "Milk" };
		const current = { ...submitted, name: "Bread" };
		expect(resetSubmittedDraft(current, submitted)).toBe(current);
	});

	it("preserves a replacement draft even when its values are equal", () => {
		const submitted = { ...createItemDraft(), name: "Milk" };
		const current = { ...submitted };
		expect(resetSubmittedDraft(current, submitted)).toBe(current);
	});
});

describe("defensive form validation", () => {
	it("does not request a category for a non-text name", () => {
		const suggest = vi.fn();
		const draft = { ...createItemDraft(), name: 42 };
		expect(resolveDraftCategory(draft, suggest).category).toBe("other");
		expect(suggest).not.toHaveBeenCalled();
		expect(getItemFormValue(draft, "other")).toBeNull();
	});
	it.each(["1e1", "0x10", true])("rejects invalid quantity %s", (quantity) => {
		expect(
			getItemFormValue(
				{ ...createItemDraft(), name: "Milk", quantity },
				"dairy",
			),
		).toBeNull();
	});
});
