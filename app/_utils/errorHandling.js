// Only explicitly recognized messages may be shown to users.
// Supabase errors can be plain objects rather than Error instances.
const friendlyErrorMessages = new Set([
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
]);

export function getFriendlyErrorMessage(error, fallbackMessage) {
	if (friendlyErrorMessages.has(error?.message)) {
		return error.message;
	}

	if (error?.code === "42501") {
		return "You do not have permission to perform this action.";
	}

	return fallbackMessage;
}
