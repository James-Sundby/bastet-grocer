import { getFriendlyErrorMessage } from "./errorHandling";

// Only fixed application operation names and recognized diagnostic values may
// enter the console. Never pass IDs, names, query keys or payloads to the logger.
const operations = new Set([
	"categoryPreferences.load",
	"categoryPreferences.upsert",
	"household.session",
	"itemForm.rememberCategory",
	"itemForm.submit",
	"items.add",
	"items.changeQuantity",
	"items.clear",
	"items.clearCompleted",
	"items.load",
	"items.realtime",
	"items.remove",
	"items.update",
	"items.updateStatus",
	"lists.create",
	"lists.delete",
	"lists.load",
	"lists.realtime",
	"lists.rename",
	"quickAdd.initialLoad",
	"quickAdd.routeError",
	"quickAdds.add",
	"quickAdds.changeQuantity",
	"quickAdds.load",
	"quickAdds.remove",
	"quickAdds.sendToList",
	"quickAdds.update",
	"shoppingList.initialLoad",
	"shoppingList.routeError",
]);

const errorNames = new Set([
	"Error",
	"TypeError",
	"RangeError",
	"ReferenceError",
	"SyntaxError",
	"AbortError",
	"TimeoutError",
	"PostgrestError",
	"AuthApiError",
	"AuthSessionMissingError",
	"AuthRetryableFetchError",
]);

const errorCodes = new Set([
	"08006", // Connection failure
	"22001", // String too long
	"22P02", // Invalid text representation
	"23502", // Not-null violation
	"23503", // Foreign-key violation
	"23505", // Unique violation
	"23514", // Check violation
	"40001", // Serialization failure
	"40P01", // Deadlock
	"42501", // Insufficient privilege
	"57014", // Query canceled
	"P0001", // Raised database exception
	"PGRST003",
	"PGRST116",
	"PGRST301",
	"PGRST302",
	"PGRST303",
	"CHANNEL_ERROR",
	"TIMED_OUT",
	"CLOSED",
]);

// These exact, application-defined messages are safe for diagnostics even
// though some are intentionally not exposed in user-facing notifications.
const diagnosticMessages = new Set([
	"Organization ID is required.",
	"Organization is required.",
	"User ID is required.",
	"List ID is required.",
	"Item ID is required.",
	"Invalid item completion status.",
	"Quick add ID is required.",
	"Quantity change must be -1 or 1.",
	"No household shopping lists are available.",
	"Household session is not ready.",
	"Supabase access token is required.",
	"This view is no longer active.",
]);

// Only expected, actionable mutation rejections are warnings. Unknown
// failures, authorization problems and initial loads remain errors.
const mutationOperations = new Set([
	"items.add",
	"items.changeQuantity",
	"items.clear",
	"items.clearCompleted",
	"items.remove",
	"items.update",
	"items.updateStatus",
	"lists.create",
	"lists.delete",
	"lists.rename",
	"quickAdds.add",
	"quickAdds.changeQuantity",
	"quickAdds.remove",
	"quickAdds.sendToList",
	"quickAdds.update",
]);

const expectedRejections = new Set([
	"This item is already on your shopping list. Adding this quantity would exceed the maximum of 99.",
	"This item is no longer available. Refresh your shopping list and try again.",
	"Quantity cannot be below 1.",
	"Quantity cannot exceed 99.",
	"This Quick Add is no longer available. Refresh your Quick Adds and try again.",
	"Item details are required.",
	"Item name must be text.",
	"Note must be text.",
	"List title must be text.",
	"Item name is required.",
	"List title is required.",
	"Category is required.",
	"Quantity must be a whole number between 1 and 99.",
	"Quantity must stay between 1 and 99.",
	"Item name must be 50 characters or less.",
	"Note must be 120 characters or less.",
	"Invalid category.",
	"List title must be 50 characters or less.",
	"Item name must be between 1 and 50 characters.",
	"Every household needs at least one shopping list.",
	"An item with that name is already on your shopping list. Choose a different name or update the existing item.",
	"An item with that name is already in your Quick Adds. Choose a different name or update the existing item.",
	"This item is already in your Quick Adds. Adding this quantity would exceed the maximum of 99.",
	"This item is out of date. Refresh your shopping list and reopen the editor.",
	"This Quick Add is out of date. Refresh your Quick Adds and reopen the editor.",
	"This item may have changed or become unavailable. Refresh your shopping list and reopen the editor.",
	"This Quick Add may have changed or become unavailable. Refresh your Quick Adds and reopen the editor.",
	"The item may be unavailable or the new quantity would be outside 1–99. Refresh your shopping list and try again.",
	"The Quick Add may be unavailable or the new quantity would be outside 1–99. Refresh your Quick Adds and try again.",
]);

const MAX_CAUSE_DEPTH = 2;

function summarizeError(error, depth = 0) {
	const name = error?.name;
	const code = error?.code;
	const message = error?.message;
	const safeMessage = diagnosticMessages.has(message)
		? message
		: getFriendlyErrorMessage({ code, message }, null);
	const summary = {
		type: errorNames.has(name) ? name : "UnknownError",
	};

	if (errorCodes.has(code)) summary.code = code;
	if (safeMessage) summary.message = safeMessage;

	// Bound traversal even for a circular or unusually deep error cause chain.
	if (
		depth < MAX_CAUSE_DEPTH &&
		error?.cause != null &&
		error.cause !== error
	) {
		summary.cause = summarizeError(error.cause, depth + 1);
	}

	return summary;
}

function isExpectedRejection(operation, summary) {
	// Keep recognized authorization failures at error severity, including causes.
	let current = summary;
	while (current) {
		if (
			current.code === "42501" ||
			current.code === "PGRST301" ||
			current.code === "PGRST302" ||
			current.code === "PGRST303" ||
			current.type === "AuthApiError" ||
			current.type === "AuthSessionMissingError" ||
			current.type === "AuthRetryableFetchError"
		) {
			return false;
		}
		current = current.cause;
	}

	if (operation === "lists.realtime" || operation === "items.realtime") {
		return summary.code === "CLOSED" || summary.code === "TIMED_OUT";
	}

	return (
		mutationOperations.has(operation) && expectedRejections.has(summary.message)
	);
}

export function logError(operation, error) {
	try {
		const safeOperation = operations.has(operation) ? operation : "unknown";
		const summary = summarizeError(error);
		const entry = { operation: safeOperation, error: summary };

		if (isExpectedRejection(safeOperation, summary)) {
			console.warn("[Bastet Grocer]", entry);
		} else {
			console.error("[Bastet Grocer]", entry);
		}
	} catch {
		// Diagnostics must not replace the original failure or prevent recovery.
	}
}

// Recovery diagnostics contain only fixed collection and lifecycle labels.
export function logRealtimeEvent(operation, event) {
	try {
		if (operation !== "lists.realtime" && operation !== "items.realtime")
			return;
		if (event !== "RECONNECT_ATTEMPT" && event !== "RECONNECTED") return;
		console.info("[Bastet Grocer]", { operation, event });
	} catch {
		// Diagnostics must not interrupt subscription recovery.
	}
}
