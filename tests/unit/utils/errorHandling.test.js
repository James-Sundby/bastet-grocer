import { describe, expect, it } from "vitest";
import { getFriendlyErrorMessage } from "@/app/_utils/errorHandling";

const fallback = "There was a problem saving your changes.";

describe("getFriendlyErrorMessage", () => {
	it.each([
		"Item name is required.",
		"List title is required.",
		"Category is required.",
		"Quantity must be a whole number between 1 and 99.",
		"Quantity must stay between 1 and 99.",
		"That item is already on this list.",
		"That item is already in your quick adds.",
		"Create or select a list before adding items.",
		"Organization is required.",
		"List ID is required.",
		"This item is out of date. Refresh the list and try again.",
		"Someone else changed or removed this item. Refresh the list and reopen the editor.",
		"Item name must be 50 characters or less.",
		"Note must be 120 characters or less.",
		"Invalid category.",
		"Quantity change must be -1 or 1.",
		"List title must be 50 characters or less.",
		"Item name must be between 1 and 50 characters.",
		"You do not have permission to edit this household.",
		"Only household administrators can clear completed items.",
		"Only household administrators can delete shopping lists.",
		"Every household needs at least one shopping list.",
		"List not found.",
		"Shopping list not found.",
		"Quick add item not found.",
		"Item not found or quantity must stay between 1 and 99.",
		"Quick add not found or quantity must stay between 1 and 99.",
		"Shopping list could not be deleted.",
		"No items were removed. Refresh your shopping list and try again.",
	])("preserves the recognized message: %s", (message) => {
		expect(getFriendlyErrorMessage(new Error(message), fallback)).toBe(message);
	});

	it("accepts a plain Supabase error without exposing other fields", () => {
		const error = {
			code: "P0001",
			message: "Every household needs at least one shopping list.",
			details: "private database details",
			hint: "private database hint",
		};

		expect(getFriendlyErrorMessage(error, fallback)).toBe(error.message);
	});

	it("maps an unknown permission error to a safe message", () => {
		const error = {
			code: "42501",
			message: "permission denied for table lists",
		};

		expect(getFriendlyErrorMessage(error, fallback)).toBe(
			"You do not have permission to perform this action.",
		);
	});

	it("prefers a recognized permission message over the generic one", () => {
		const error = {
			code: "42501",
			message: "Only household administrators can delete shopping lists.",
		};

		expect(getFriendlyErrorMessage(error, fallback)).toBe(error.message);
	});

	it.each([
		new Error("Unexpected database failure"),
		{ code: "23505", message: "duplicate key violates unique constraint" },
		{ message: "List title is required. Extra private details" },
		{ message: "" },
		{ message: 123 },
		{ details: "private database details" },
		{},
		null,
		undefined,
		"List title is required.",
		42,
	])("uses the fallback for an unrecognized error: %s", (error) => {
		expect(getFriendlyErrorMessage(error, fallback)).toBe(fallback);
	});

	it("preserves the operation-specific fallback", () => {
		expect(getFriendlyErrorMessage(null, "Couldn't delete list.")).toBe(
			"Couldn't delete list.",
		);
	});
});
