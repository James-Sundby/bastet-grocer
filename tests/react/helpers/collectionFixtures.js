import { vi } from "vitest";

export function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

// Exercise the real subscription utility without opening a network connection.
export function createRealtimeClient() {
	const channels = [];
	const client = {
		realtime: { setAuth: vi.fn().mockResolvedValue(undefined) },
		channel: vi.fn((topic) => {
			const channel = {
				topic,
				on: vi.fn((_event, _filter, callback) => {
					channel.emitChange = callback;
					return channel;
				}),
				subscribe: vi.fn((callback) => {
					channel.emitStatus = callback;
					callback("SUBSCRIBED");
					return channel;
				}),
			};
			channels.push(channel);
			return channel;
		}),
		removeChannel: vi.fn(async (channel) => {
			const index = channels.indexOf(channel);
			if (index !== -1) channels.splice(index, 1);
			return "ok";
		}),
		getChannels: () => [...channels],
	};
	return client;
}
