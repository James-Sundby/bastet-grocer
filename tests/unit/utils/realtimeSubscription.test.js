import { describe, expect, it } from "vitest";
import { createRealtimeSubscription } from "@/app/_utils/realtimeSubscription";

function setup({
	trackRecovery = false,
	initialStatus,
	setAuth = async () => {},
} = {}) {
	const channels = [];
	const attached = new Set();
	const removals = [];
	const errors = [];
	const recoveryEvents = [];
	const timers = new Map();
	let available = true;
	let invalidations = 0;
	let timerId = 0;
	let failCreate = false;
	let remove = async (channel) => {
		attached.delete(channel);
		channel.status?.("CLOSED");
		return "ok";
	};
	const supabase = {
		realtime: { setAuth },
		channel(topic, options) {
			if (failCreate) throw new Error("Setup failed");
			const channel = {
				topic,
				options,
				on(event, options, callback) {
					this.event = event;
					this.filter = options;
					this.change = callback;
					return this;
				},
				subscribe(callback) {
					this.status = callback;
					if (initialStatus) callback(initialStatus);
					return this;
				},
			};
			channels.push(channel);
			attached.add(channel);
			return channel;
		},
		getChannels: () => [...attached],
		removeChannel(channel) {
			removals.push(channel);
			return remove(channel);
		},
	};
	const subscription = createRealtimeSubscription({
		supabase,
		topic: "bastet:items:test",
		invalidate: () => {
			invalidations += 1;
		},
		onError: (error) => errors.push(error),
		onRecoveryEvent: trackRecovery
			? (event) => recoveryEvents.push(event)
			: undefined,
		canConnect: () => available,
		setTimer: (callback, delay) => {
			const id = ++timerId;
			timers.set(id, { callback, delay });
			return id;
		},
		clearTimer: (id) => timers.delete(id),
	});
	return {
		subscription,
		channels,
		attached,
		removals,
		errors,
		recoveryEvents,
		timers,
		invalidations: () => invalidations,
		setAvailable: (value) => {
			available = value;
		},
		setRemove: (fn) => {
			remove = fn;
		},
		setFailCreate: (value) => {
			failCreate = value;
		},
		delay: () => [...timers.values()][0]?.delay,
		async fireTimer() {
			const [id, timer] = [...timers.entries()][0];
			timers.delete(id);
			timer.callback();
			// Let the asynchronous removeChannel operation settle.
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		},
	};
}

describe("createRealtimeSubscription", () => {
	it("subscribes once to a private topic and refreshes on invalidation", async () => {
		const s = setup();
		await s.subscription.resume();
		await s.subscription.resume();
		expect(s.channels.length).toBe(1);
		expect(s.channels[0].topic).toBe("bastet:items:test");
		expect(s.channels[0].options).toEqual({ config: { private: true } });
		expect(s.channels[0].filter).toEqual({ event: "changed" });
		expect(s.channels[0].event).toBe("broadcast");
		s.channels[0].status("SUBSCRIBED");
		s.channels[0].status("SUBSCRIBED");
		s.channels[0].change();
		expect(s.invalidations()).toBe(3);
		expect(s.timers.size).toBe(0);
	});

	it("does not join after disposal while Clerk authorization is pending", async () => {
		let done;
		const s = setup({
			setAuth: () =>
				new Promise((resolve) => {
					done = resolve;
				}),
		});
		const joining = s.subscription.resume();
		await s.subscription.resume();
		expect(s.channels).toHaveLength(0);
		s.subscription.dispose();
		done();
		await joining;
		expect(s.channels).toHaveLength(0);
		expect(s.timers.size).toBe(0);
	});
	it("retries authorization without opening a public channel", async () => {
		let first = true;
		const s = setup({
			setAuth: async () => {
				if (first) {
					first = false;
					throw new Error("Unavailable");
				}
			},
		});
		await s.subscription.resume();
		expect(s.channels).toHaveLength(0);
		expect(s.delay()).toBe(2000);
		await s.fireTimer();
		expect(s.channels[0].options.config.private).toBe(true);
	});

	it("waits for a previous channel to leave the same private topic", async () => {
		const s = setup();
		const leaving = { topic: "realtime:bastet:items:test" };
		s.attached.add(leaving);
		await s.subscription.resume();
		expect(s.channels).toHaveLength(0);
		expect(s.delay()).toBe(2000);
		s.attached.delete(leaving);
		await s.fireTimer();
		expect(s.channels).toHaveLength(1);
		expect(s.channels[0].topic).toBe("bastet:items:test");
	});

	it("replaces a closed channel and refreshes after the replacement joins", async () => {
		const s = setup();
		await s.subscription.resume();
		const first = s.channels[0];
		first.status("SUBSCRIBED");
		first.status("CLOSED");
		first.status("CLOSED");
		expect(s.errors.length).toBe(1);
		expect(s.delay()).toBe(2000);
		await s.fireTimer();
		expect(s.channels.length).toBe(2);
		expect(s.removals).toEqual([first]);
		expect(s.attached.size).toBe(1);
		expect(s.channels[1].topic).toBe(first.topic);
		const before = s.invalidations();
		first.change();
		first.status("SUBSCRIBED");
		first.status("CLOSED");
		expect(s.invalidations()).toBe(before);
		s.channels[1].status("SUBSCRIBED");
		expect(s.invalidations()).toBe(before + 1);
		expect(s.errors.length).toBe(1);
	});

	it("lets the SDK recover transient errors without replacing the channel", async () => {
		const s = setup();
		await s.subscription.resume();
		const channel = s.channels[0];
		channel.status("SUBSCRIBED");
		const error = new Error("Connection interrupted");
		channel.status("CHANNEL_ERROR", error);
		channel.status("CHANNEL_ERROR", error);
		expect(s.errors).toEqual([{ code: "CHANNEL_ERROR", cause: error }]);
		expect(s.delay()).toBe(30000);
		channel.status("SUBSCRIBED");
		expect(s.timers.size).toBe(0);
		expect(s.channels.length).toBe(1);
		expect(s.invalidations()).toBe(3);
	});

	it("replaces a channel if a timeout persists beyond the recovery grace", async () => {
		const s = setup();
		await s.subscription.resume();
		s.channels[0].status("TIMED_OUT");
		expect(s.delay()).toBe(30000);
		await s.fireTimer();
		expect(s.channels.length).toBe(2);
		expect(s.attached.size).toBe(1);
	});

	it("recovers when the SDK never reports an initial status", async () => {
		const s = setup();
		await s.subscription.resume();
		expect(s.delay()).toBe(30000);
		await s.fireTimer();
		expect(s.channels.length).toBe(2);
	});

	it("backs off repeated closures and caps the delay", async () => {
		const s = setup();
		await s.subscription.resume();
		for (const delay of [2000, 4000, 8000, 16000, 30000, 30000]) {
			s.channels.at(-1).status("CLOSED");
			expect(s.delay()).toBe(delay);
			await s.fireTimer();
			expect(s.attached.size).toBe(1);
		}
		s.channels.at(-1).status("SUBSCRIBED");
		s.channels.at(-1).status("CLOSED");
		expect(s.delay()).toBe(2000);
	});

	it("defers initial subscription when offline or hidden", async () => {
		const s = setup();
		s.setAvailable(false);
		await s.subscription.resume();
		expect(s.channels.length).toBe(0);
		expect(s.timers.size).toBe(0);
		s.setAvailable(true);
		await s.subscription.resume();
		expect(s.channels.length).toBe(1);
	});

	it("defers a scheduled replacement while offline and resumes later", async () => {
		const s = setup();
		await s.subscription.resume();
		s.channels[0].status("CLOSED");
		s.setAvailable(false);
		await s.fireTimer();
		expect(s.channels.length).toBe(1);
		expect(s.removals.length).toBe(0);
		s.setAvailable(true);
		await s.subscription.resume();
		await s.subscription.resume();
		expect(s.timers.size).toBe(1);
		await s.fireTimer();
		expect(s.channels.length).toBe(2);
	});

	it("cancels retry and ignores cleanup callbacks after disposal", async () => {
		const s = setup();
		await s.subscription.resume();
		const channel = s.channels[0];
		s.subscription.dispose();
		channel.change();
		channel.status("SUBSCRIBED");
		channel.status("CLOSED");
		await s.subscription.resume();
		s.subscription.dispose();
		expect(s.timers.size).toBe(0);
		expect(s.removals.length).toBe(1);
		expect(s.errors.length).toBe(0);
		expect(s.invalidations()).toBe(0);
		expect(s.channels.length).toBe(1);
	});

	it("does not create a new channel if disposed while removal is pending", async () => {
		const s = setup();
		let finish;
		s.setRemove(
			() =>
				new Promise((resolve) => {
					finish = resolve;
				}),
		);
		await s.subscription.resume();
		s.channels[0].status("CLOSED");
		await s.fireTimer();
		s.subscription.dispose();
		finish("ok");
		await Promise.resolve();
		await Promise.resolve();
		expect(s.channels.length).toBe(1);
		expect(s.removals.length).toBe(1);
		expect(s.timers.size).toBe(0);
	});

	it("does not accumulate channels when removal fails", async () => {
		const s = setup();
		s.setRemove(async () => "timed out");
		await s.subscription.resume();
		s.channels[0].status("CLOSED");
		await s.fireTimer();
		expect(s.channels.length).toBe(1);
		expect(s.timers.size).toBe(1);
		s.setRemove(async (channel) => {
			s.attached.delete(channel);
			return "ok";
		});
		await s.fireTimer();
		expect(s.channels.length).toBe(2);
		expect(s.attached.size).toBe(1);
	});

	it("handles rejected channel cleanup without an unhandled rejection", async () => {
		const s = setup();
		const error = new Error("Removal failed");
		s.setRemove(async () => {
			throw error;
		});
		await s.subscription.resume();
		s.channels[0].status("CLOSED");
		await s.fireTimer();
		expect(s.errors.at(-1)).toEqual({ code: "CHANNEL_ERROR", cause: error });
		expect(s.channels.length).toBe(1);
		expect(s.timers.size).toBe(1);
	});

	it("recovers from synchronous channel creation failures", async () => {
		const s = setup();
		s.setFailCreate(true);
		await s.subscription.resume();
		expect(s.errors[0].code).toBe("CHANNEL_ERROR");
		expect(s.delay()).toBe(2000);
		s.setFailCreate(false);
		await s.fireTimer();
		expect(s.channels.length).toBe(1);
	});

	it("allows replacement when the SDK already removed the closed channel", async () => {
		const s = setup();
		await s.subscription.resume();
		const channel = s.channels[0];
		s.attached.delete(channel);
		s.setRemove(async () => "timed out");
		channel.status("CLOSED");
		await s.fireTimer();
		expect(s.channels.length).toBe(2);
		expect(s.attached.size).toBe(1);
	});

	it("ignores unknown SDK statuses without changing a healthy subscription", async () => {
		const s = setup({ trackRecovery: true });
		await s.subscription.resume();
		const channel = s.channels[0];
		channel.status("SUBSCRIBED");
		channel.status("UNKNOWN_STATUS");
		await s.subscription.resume();
		channel.change();
		expect(s.errors).toEqual([]);
		expect(s.recoveryEvents).toEqual([]);
		expect(s.invalidations()).toBe(2);
		expect(s.timers.size).toBe(0);
		expect(s.channels.length).toBe(1);
	});

	it("reports replacement attempts and successful recovery only once per recovery", async () => {
		const s = setup({ trackRecovery: true });
		await s.subscription.resume();
		s.channels[0].status("SUBSCRIBED");
		expect(s.recoveryEvents).toEqual([]);
		s.channels[0].status("CLOSED");
		await s.fireTimer();
		expect(s.recoveryEvents).toEqual(["RECONNECT_ATTEMPT"]);
		s.channels[1].status("SUBSCRIBED");
		s.channels[1].status("SUBSCRIBED");
		expect(s.recoveryEvents).toEqual(["RECONNECT_ATTEMPT", "RECONNECTED"]);
	});

	it("reports SDK recovery without claiming a replacement attempt occurred", async () => {
		const s = setup({ trackRecovery: true });
		await s.subscription.resume();
		const channel = s.channels[0];
		channel.status("SUBSCRIBED");
		channel.status("CHANNEL_ERROR");
		channel.status("SUBSCRIBED");
		expect(s.recoveryEvents).toEqual(["RECONNECTED"]);
		expect(s.channels.length).toBe(1);
		expect(s.timers.size).toBe(0);
	});

	it("does not schedule an initial retry when subscription succeeds synchronously", async () => {
		const s = setup({ initialStatus: "SUBSCRIBED" });
		await s.subscription.resume();
		expect(s.invalidations()).toBe(1);
		expect(s.timers.size).toBe(0);
		await s.subscription.resume();
		expect(s.channels.length).toBe(1);
	});

	it("waits for connectivity when it is lost during channel removal", async () => {
		const s = setup();
		let finish;
		s.setRemove(
			(channel) =>
				new Promise((resolve) => {
					finish = () => {
						s.attached.delete(channel);
						resolve("ok");
					};
				}),
		);
		await s.subscription.resume();
		s.channels[0].status("CLOSED");
		await s.fireTimer();
		await s.subscription.resume();
		expect(s.channels.length).toBe(1);
		s.setAvailable(false);
		finish();
		await Promise.resolve();
		await Promise.resolve();
		expect(s.channels.length).toBe(1);
		expect(s.attached.size).toBe(0);
		expect(s.timers.size).toBe(0);
		s.setAvailable(true);
		await s.subscription.resume();
		expect(s.channels.length).toBe(2);
		expect(s.attached.size).toBe(1);
	});

	it.each(["timeout", "rejection"])(
		"does not report a late cleanup %s after disposal",
		async (outcome) => {
			const s = setup({ trackRecovery: true });
			let finish;
			s.setRemove(
				() =>
					new Promise((resolve, reject) => {
						finish = () => {
							if (outcome === "rejection") reject(new Error("Removal failed"));
							else resolve("timed out");
						};
					}),
			);
			await s.subscription.resume();
			s.subscription.dispose();
			finish();
			return Promise.resolve().then(() => {
				expect(s.errors).toEqual([]);
				expect(s.recoveryEvents).toEqual([]);
				expect(s.timers.size).toBe(0);
				expect(s.channels.length).toBe(1);
			});
		},
	);

	it("resumes the grace period after a transient failure while offline", async () => {
		const s = setup();
		await s.subscription.resume();
		const channel = s.channels[0];
		channel.status("SUBSCRIBED");
		s.setAvailable(false);
		channel.status("CHANNEL_ERROR");
		expect(s.invalidations()).toBe(1);
		expect(s.timers.size).toBe(0);
		s.setAvailable(true);
		await s.subscription.resume();
		expect(s.delay()).toBe(30000);
		await s.fireTimer();
		expect(s.channels.length).toBe(2);
	});
});
