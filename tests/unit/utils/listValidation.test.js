import { describe, expect, it } from "vitest";
import { normalizeListTitle } from "@/app/_utils/listValidation";

describe("normalizeListTitle", () => {
	it.each(["Groceries", "  Groceries  ", "a".repeat(50), "Épicerie"])(
		"normalizes a valid title %s",
		(title) => expect(normalizeListTitle(title)).toBe(title.trim()),
	);
	it.each(["", "  ", null, undefined])("rejects empty title %s", (title) => {
		expect(() => normalizeListTitle(title)).toThrow("List title is required.");
	});
	it.each([true, 12, { title: "Groceries" }, { value: ["Groceries"] }])(
		"rejects non-text title %s",
		(value) => {
			expect(() => normalizeListTitle(value?.value ?? value)).toThrow(
				"List title must be text.",
			);
		},
	);
	it("rejects a title beyond the length limit", () => {
		expect(() => normalizeListTitle("a".repeat(51))).toThrow(
			"List title must be 50 characters or less.",
		);
	});
});
