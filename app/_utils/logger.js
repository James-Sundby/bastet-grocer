import { getFriendlyErrorMessage } from "./errorHandling";

// Only fixed application operation names and recognized diagnostic values may
// enter the console. Never pass IDs, names, query keys or payloads to the logger.
const operations = new Set([
	"categoryPreferences.load",
	"categoryPreferences.upsert",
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
	"quickAdds.add",
	"quickAdds.changeQuantity",
	"quickAdds.load",
	"quickAdds.remove",
	"quickAdds.sendToList",
	"quickAdds.update",
	"shoppingList.initialLoad",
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
	"Quick add ID is required.",
	"Quantity change must be -1 or 1.",
	"No household shopping lists are available.",
	"Supabase access token is required.",
	"This view is no longer active.",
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

export function logError(operation, error) {
	try {
		console.error("[Bastet Grocer]", {
			operation: operations.has(operation) ? operation : "unknown",
			error: summarizeError(error),
		});
	} catch {
		// Diagnostics must not replace the original failure or prevent recovery.
	}
}
