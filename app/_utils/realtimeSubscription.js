// Give the SDK a chance to recover transient errors before replacing a channel.
const RECOVERY_GRACE_MS = 30000;
const RETRY_MIN_MS = 2000;
const RETRY_MAX_MS = 30000;
let subscriptionSequence = 0;

export function createRealtimeSubscription({
	supabase,
	topic,
	filter,
	invalidate,
	onError,
	onRecoveryEvent,
	canConnect,
	setTimer = setTimeout,
	clearTimer = clearTimeout,
}) {
	let active = true;
	let current = null;
	let timer = null;
	let removing = false;
	let retryDelay = RETRY_MIN_MS;
	let recovering = false;

	function cancelRetry() {
		if (timer !== null) clearTimer(timer);
		timer = null;
	}

	function scheduleRetry(delay) {
		if (!active || timer !== null || !canConnect()) return;
		timer = setTimer(() => {
			timer = null;
			void recover();
		}, delay);
	}

	function backoff() {
		const delay = retryDelay;
		retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS);
		return delay;
	}

	// A failed removal must not leave us opening more and more channels.
	async function remove(record) {
		try {
			const result = await supabase.removeChannel(record.channel);
			if (result === "ok" || !supabase.getChannels().includes(record.channel)) {
				return true;
			}
			if (active) onError({ code: "CHANNEL_ERROR" });
		} catch (error) {
			if (active) onError({ code: "CHANNEL_ERROR", cause: error });
		}
		return false;
	}

	async function recover() {
		if (!active || removing || !canConnect()) return;
		if (current?.status === "SUBSCRIBED") return;
		recovering = true;

		if (current) {
			const record = current;
			record.retired = true;
			removing = true;
			const removed = await remove(record);
			removing = false;
			if (!active) return;
			if (!removed) {
				scheduleRetry(backoff());
				return;
			}
			current = null;
		}

		if (canConnect()) start();
	}

	function start() {
		if (!active || current || removing || !canConnect()) return;
		const record = { channel: null, status: null, retired: false };
		try {
			if (recovering) onRecoveryEvent?.("RECONNECT_ATTEMPT");
			record.channel = supabase.channel(`${topic}:${++subscriptionSequence}`);
			current = record;
			const isCurrent = () => active && current === record && !record.retired;
			record.channel
				.on("postgres_changes", filter, () => {
					if (isCurrent()) invalidate();
				})
				.subscribe((status, error) => {
					if (!isCurrent()) return;
					if (status === "SUBSCRIBED") {
						record.status = status;
						cancelRetry();
						retryDelay = RETRY_MIN_MS;
						if (recovering) {
							recovering = false;
							onRecoveryEvent?.("RECONNECTED");
						}
						// A successful rejoin can follow missed events even if no failure
						// status was observed by the application.
						invalidate();
						return;
					}
					if (
						status !== "CHANNEL_ERROR" &&
						status !== "TIMED_OUT" &&
						status !== "CLOSED"
					) {
						return;
					}
					if (record.status === status) return;
					const wasSubscribed = record.status === "SUBSCRIBED";
					record.status = status;
					recovering = true;
					onError({ code: status, cause: error });
					if (wasSubscribed && canConnect()) invalidate();
					if (status === "CLOSED") {
						cancelRetry();
						scheduleRetry(backoff());
					} else {
						scheduleRetry(RECOVERY_GRACE_MS);
					}
				});
			// Also recover if the SDK never reports a subscription status.
			if (record.status !== "SUBSCRIBED") scheduleRetry(RECOVERY_GRACE_MS);
		} catch (error) {
			recovering = true;
			onError({ code: "CHANNEL_ERROR", cause: error });
			record.retired = true;
			record.status = "CHANNEL_ERROR";
			cancelRetry();
			scheduleRetry(backoff());
		}
	}

	function resume() {
		if (!active || removing || !canConnect()) return;
		if (!current && timer === null) start();
		else if (current?.status !== "SUBSCRIBED" && timer === null) {
			scheduleRetry(
				current?.retired || current?.status === "CLOSED"
					? RETRY_MIN_MS
					: RECOVERY_GRACE_MS,
			);
		}
	}

	function dispose() {
		active = false;
		cancelRetry();
		if (current && !removing) {
			current.retired = true;
			void remove(current);
		}
		current = null;
	}

	return { resume, dispose };
}
