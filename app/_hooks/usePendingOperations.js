"use client";

import { useState } from "react";
import { createPendingOperations } from "../_utils/pendingOperations";

export function usePendingOperations(scope) {
	const [scopes, setScopes] = useState(() => new Map());
	const [tracker] = useState(() => createPendingOperations(setScopes));
	const current = scopes.get(scope);

	return {
		runPending: (itemId, operation, action) =>
			tracker.run(scope, itemId, operation, action),
		pendingOperationFor: (itemId) =>
			current?.get(null) ?? current?.get(itemId) ?? null,
		hasPendingOperations: Boolean(current?.size),
	};
}
