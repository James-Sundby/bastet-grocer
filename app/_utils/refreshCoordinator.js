export function createRefreshCoordinator({ load, onSuccess, onError }) {
	let active = true;
	let generation = 0;
	let pending = false;
	let running = false;
	let scheduled = false;
	let writes = 0;
	let waiters = [];

	const isCurrent = () => active;

	function settle(rows) {
		const callbacks = waiters;
		waiters = [];
		callbacks.forEach((resolve) => {
			resolve(rows);
		});
	}

	function schedule() {
		if (!active || running || scheduled || writes || !pending) return;

		scheduled = true;
		queueMicrotask(() => {
			scheduled = false;
			void drain();
		});
	}

	async function drain() {
		if (!active || running || writes || !pending) return;

		running = true;
		pending = false;
		const version = generation;

		try {
			const rows = await load(isCurrent);

			if (active && version === generation && !writes) {
				onSuccess(rows);
				settle(rows);
			}
		} catch (error) {
			if (active && version === generation && !writes) {
				onError(error);
				settle(null);
			}
		} finally {
			running = false;
			schedule();
		}
	}

	function invalidate() {
		if (!active) return;
		generation += 1;
		pending = true;
		schedule();
	}

	function poll() {
		if (!running && !pending && !writes) invalidate();
	}

	function refresh() {
		if (!active) return Promise.resolve(null);
		return new Promise((resolve) => {
			waiters.push(resolve);
			invalidate();
		});
	}

	async function mutate(write) {
		if (!active) throw new Error("This view is no longer active.");

		writes += 1;
		invalidate();

		let rows = null;
		let value;
		try {
			value = await write();
		} finally {
			writes -= 1;
			rows = await refresh();
		}

		return { value, rows };
	}

	function dispose() {
		active = false;
		pending = false;
		settle(null);
	}

	return { isCurrent, invalidate, poll, refresh, mutate, dispose };
}
