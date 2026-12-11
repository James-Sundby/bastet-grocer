// A null item ID reserves the entire collection (e.g. add or bulk delete).
// Item operations otherwise reserve only their own row within the scope.
export function createPendingOperations(onChange) {
	let scopes = new Map();

	async function run(scope, itemId, operation, action) {
		if (!scope) return false;
		const current = scopes.get(scope) ?? new Map();
		if (
			current.has(null) ||
			current.has(itemId) ||
			(itemId === null && current.size > 0)
		) {
			return false;
		}

		const next = new Map(current);
		next.set(itemId, operation);
		scopes = new Map(scopes).set(scope, next);
		onChange(scopes);

		try {
			return await action();
		} finally {
			const remaining = new Map(scopes.get(scope));
			remaining.delete(itemId);
			scopes = new Map(scopes);
			if (remaining.size) {
				scopes.set(scope, remaining);
			} else {
				scopes.delete(scope);
			}
			onChange(scopes);
		}
	}

	return { run };
}
