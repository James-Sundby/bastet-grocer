// Only explicitly recognized messages may be shown to users.
// Supabase errors can be plain objects rather than Error instances.
const friendlyErrorMessages = new Set([
	"Item details are required.",
	"Item name must be text.",
	"Note must be text.",
	"List title must be text.",
	"Item name is required.",
	"List title is required.",
	"Category is required.",
	"Quantity must be a whole number between 1 and 99.",
	"Quantity must stay between 1 and 99.",
	"Create or select a list before adding items.",
	"Item name must be 50 characters or less.",
	"Note must be 120 characters or less.",
	"Invalid category.",
	"List title must be 50 characters or less.",
	"Item name must be between 1 and 50 characters.",
	"You do not have permission to edit this household.",
	"Only household administrators can clear completed items.",
	"Only household administrators can delete shopping lists.",
	"Every household needs at least one shopping list.",
	"Shopping list could not be deleted.",
	"No items were removed. Refresh your shopping list and try again.",
	"An item with that name is already on your shopping list. Choose a different name or update the existing item.",
	"An item with that name is already in your Quick Adds. Choose a different name or update the existing item.",
	"This item is already in your Quick Adds. Adding this quantity would exceed the maximum of 99.",
	"This item is no longer available or cannot be removed. Refresh your shopping list and try again.",
	"This item is no longer available or cannot be updated. Refresh your shopping list and try again.",
	"This Quick Add is no longer available or cannot be removed. Refresh your Quick Adds and try again.",
	"This shopping list is no longer available or cannot be renamed. Refresh your lists and try again.",
	"This item is out of date. Refresh your shopping list and reopen the editor.",
	"This Quick Add is out of date. Refresh your Quick Adds and reopen the editor.",
	"This item may have changed or become unavailable. Refresh your shopping list and reopen the editor.",
	"This Quick Add may have changed or become unavailable. Refresh your Quick Adds and reopen the editor.",
	"The item may be unavailable or the new quantity would be outside 1–99. Refresh your shopping list and try again.",
	"The Quick Add may be unavailable or the new quantity would be outside 1–99. Refresh your Quick Adds and try again.",
]);

// These RPC messages do not distinguish a deleted record from an inaccessible one.
const rpcRecoveryMessages = new Map([
	[
		"Shopping item combined quantity exceeds 99.",
		"This item is already on your shopping list. Adding this quantity would exceed the maximum of 99.",
	],
	[
		"Item not found.",
		"This item is no longer available. Refresh your shopping list and try again.",
	],
	["Quantity cannot be below 1.", "Quantity cannot be below 1."],
	["Quantity cannot exceed 99.", "Quantity cannot exceed 99."],

	[
		"List not found.",
		"This shopping list is no longer available. Refresh your lists and try again.",
	],
	[
		"Shopping list not found.",
		"This shopping list is no longer available. Refresh your lists and try again.",
	],
	[
		"Quick add item not found.",
		"This Quick Add is no longer available. Refresh your Quick Adds and try again.",
	],
]);

export function getFriendlyErrorMessage(error, fallbackMessage) {
	if (friendlyErrorMessages.has(error?.message)) {
		return error.message;
	}

	if (error?.code === "42501") {
		return "You do not have permission to perform this action.";
	}

	if (error?.code === "P0001" && rpcRecoveryMessages.has(error.message)) {
		return rpcRecoveryMessages.get(error.message);
	}

	return fallbackMessage;
}
