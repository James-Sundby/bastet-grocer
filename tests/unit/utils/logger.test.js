import { describe, expect, it, vi } from "vitest";
import { logError, logRealtimeEvent } from "@/app/_utils/logger";

function captureWithLevel(operation, error) {
	const errors = vi.spyOn(console, "error").mockImplementation(() => {});
	const warnings = vi.spyOn(console, "warn").mockImplementation(() => {});
	try {
		logError(operation, error);
		expect(errors.mock.calls.length + warnings.mock.calls.length).toBe(1);
		return errors.mock.calls.length
			? { level: "error", args: errors.mock.calls[0] }
			: { level: "warn", args: warnings.mock.calls[0] };
	} finally {
		errors.mockRestore();
		warnings.mockRestore();
	}
}

function capture(operation, error) {
	return captureWithLevel(operation, error).args;
}

describe("logError", () => {
	it("logs a recognized error code without exposing raw database details", () => {
		expect(
			capture("lists.create", {
				code: "42501",
				message: "permission denied for private household org_example",
				details: "private grocery data",
				hint: "private token",
			}),
		).toEqual([
			"[Bastet Grocer]",
			{
				operation: "lists.create",
				error: {
					type: "UnknownError",
					code: "42501",
					message: "You do not have permission to perform this action.",
				},
			},
		]);
	});

	it("retains a translated message and the safe code of its cause", () => {
		const message =
			"This item is already in your Quick Adds. Adding this quantity would exceed the maximum of 99.";
		const error = new Error(message, {
			cause: {
				code: "P0001",
				message: "Quantity must stay between 1 and 99.",
				details: "Cheese, household ID, private request payload",
			},
		});

		expect(capture("quickAdds.add", error)).toEqual([
			"[Bastet Grocer]",
			{
				operation: "quickAdds.add",
				error: {
					type: "Error",
					message,
					cause: {
						type: "UnknownError",
						code: "P0001",
						message: "Quantity must stay between 1 and 99.",
					},
				},
			},
		]);
	});

	it("keeps an exact internal diagnostic message out of raw payload logging", () => {
		expect(
			capture("lists.load", new Error("Organization ID is required."))[1],
		).toEqual({
			operation: "lists.load",
			error: { type: "Error", message: "Organization ID is required." },
		});
	});

	it("does not log unknown messages, names, codes, stack traces or request fields", () => {
		expect(
			capture("items.update", {
				name: "private user name",
				code: "TOKEN",
				message: "Item name is required. Private item name",
				stack: "private stack trace",
				request: { authorization: "secret token" },
				userId: "user_example",
				orgId: "org_example",
			})[1],
		).toEqual({ operation: "items.update", error: { type: "UnknownError" } });
	});

	it("does not log an unrecognized operation label", () => {
		expect(
			capture("items.load.org_example", new TypeError("private URL"))[1],
		).toEqual({
			operation: "unknown",
			error: { type: "TypeError" },
		});
	});

	it.each([
		"lists.load",
		"items.load",
		"quickAdds.load",
		"categoryPreferences.load",
	])(
		"retains the collection label %s without using a query key",
		(operation) => {
			expect(capture(operation, null)[1]).toEqual({
				operation,
				error: { type: "UnknownError" },
			});
		},
	);

	it.each(["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"])(
		"retains a recognized realtime status: %s",
		(code) => {
			expect(
				capture("items.realtime", {
					code,
					cause: new Error("private channel"),
				})[1],
			).toEqual({
				operation: "items.realtime",
				error: { type: "UnknownError", code, cause: { type: "Error" } },
			});
		},
	);

	it.each([null, undefined, "private token", 42, {}])(
		"handles a malformed error without exposing its value: %s",
		(error) => {
			expect(capture("itemForm.submit", error)[1]).toEqual({
				operation: "itemForm.submit",
				error: { type: "UnknownError" },
			});
		},
	);

	it("stops at the configured cause depth", () => {
		const error = new Error("outer", {
			cause: new Error("middle", {
				cause: new TypeError("inner", { cause: { code: "23505" } }),
			}),
		});
		expect(capture("items.update", error)[1]).toEqual({
			operation: "items.update",
			error: {
				type: "Error",
				cause: { type: "Error", cause: { type: "TypeError" } },
			},
		});
	});

	it("handles a self-referencing cause", () => {
		const error = new Error("private message");
		error.cause = error;
		expect(capture("items.update", error)[1]).toEqual({
			operation: "items.update",
			error: { type: "Error" },
		});
	});

	it("does not throw if reading an error property fails", () => {
		const error = {
			get message() {
				throw new Error("unreadable property");
			},
		};
		// A malformed error must not interrupt the application's catch block.
		logError("items.update", error);
	});

	it("does not throw if console logging fails", () => {
		const spy = vi.spyOn(console, "error").mockImplementation(() => {
			throw new Error("logging unavailable");
		});
		try {
			logError("items.update", new Error("unexpected failure"));
			expect(spy).toHaveBeenCalledTimes(1);
		} finally {
			spy.mockRestore();
		}
	});
});

describe("diagnostic severity", () => {
	it.each([
		[
			"items.update",
			"An item with that name is already on your shopping list. Choose a different name or update the existing item.",
		],
		[
			"quickAdds.add",
			"This item is already in your Quick Adds. Adding this quantity would exceed the maximum of 99.",
		],
		["lists.delete", "Every household needs at least one shopping list."],
		[
			"items.update",
			"This item may have changed or become unavailable. Refresh your shopping list and reopen the editor.",
		],
	])("warns for expected rejection in %s", (operation, message) => {
		expect(captureWithLevel(operation, new Error(message)).level).toBe("warn");
	});

	it("preserves the cause when logging a duplicate as a warning", () => {
		const message =
			"An item with that name is already on your shopping list. Choose a different name or update the existing item.";
		const result = captureWithLevel(
			"items.update",
			new Error(message, { cause: { code: "23505", details: "private" } }),
		);
		expect(result.level).toBe("warn");
		expect(result.args[1].error).toEqual({
			type: "Error",
			message,
			cause: { type: "UnknownError", code: "23505" },
		});
	});

	it.each(["CLOSED", "TIMED_OUT"])("warns for realtime %s", (code) => {
		expect(captureWithLevel("items.realtime", { code }).level).toBe("warn");
	});

	it.each([
		["items.realtime", { code: "CHANNEL_ERROR" }],
		["items.realtime", { code: "TIMED_OUT", cause: { code: "PGRST303" } }],
		["items.update", { code: "42501", message: "private" }],
		[
			"items.update",
			new Error("Quantity must stay between 1 and 99.", {
				cause: { code: "42501" },
			}),
		],
		["items.update", new TypeError("network failed")],
		[
			"shoppingList.initialLoad",
			new Error("Quantity must stay between 1 and 99."),
		],
		["unknown", new Error("Quantity must stay between 1 and 99.")],
	])("retains error severity for %s", (operation, error) => {
		expect(captureWithLevel(operation, error).level).toBe("error");
	});

	it.each(["shoppingList.routeError", "quickAdd.routeError"])(
		"logs route failures safely: %s",
		(operation) => {
			expect(
				captureWithLevel(operation, new Error("private server details")),
			).toEqual({
				level: "error",
				args: ["[Bastet Grocer]", { operation, error: { type: "Error" } }],
			});
		},
	);
});

describe("validation diagnostics", () => {
	it.each([
		["items.add", "Item details are required."],
		["items.update", "Item name must be text."],
		["quickAdds.add", "Note must be text."],
		["lists.rename", "List title must be text."],
	])("logs validation warnings for %s", (operation, message) => {
		expect(captureWithLevel(operation, new Error(message))).toEqual({
			level: "warn",
			args: [
				"[Bastet Grocer]",
				{ operation, error: { type: "Error", message } },
			],
		});
	});
	it("retains error severity for an invalid internal completion status", () => {
		const message = "Invalid item completion status.";
		expect(captureWithLevel("items.updateStatus", new Error(message))).toEqual({
			level: "error",
			args: [
				"[Bastet Grocer]",
				{ operation: "items.updateStatus", error: { type: "Error", message } },
			],
		});
	});
});

it("records a household session timeout without identifiers", () => {
	expect(
		captureWithLevel(
			"household.session",
			new Error("Household session is not ready."),
		),
	).toEqual({
		level: "error",
		args: [
			"[Bastet Grocer]",
			{
				operation: "household.session",
				error: { type: "Error", message: "Household session is not ready." },
			},
		],
	});
});

describe("logRealtimeEvent", () => {
	it.each([
		["items.realtime", "RECONNECT_ATTEMPT"],
		["lists.realtime", "RECONNECTED"],
	])("logs %s %s at info severity", (operation, event) => {
		const spy = vi.spyOn(console, "info").mockImplementation(() => {});
		try {
			logRealtimeEvent(operation, event);
			expect(spy.mock.calls).toEqual([
				["[Bastet Grocer]", { operation, event }],
			]);
		} finally {
			spy.mockRestore();
		}
	});

	it("ignores arbitrary operations and event values", () => {
		const spy = vi.spyOn(console, "info").mockImplementation(() => {});
		try {
			logRealtimeEvent("items.realtime.private-id", "RECONNECTED");
			logRealtimeEvent("items.realtime", "private token");
			expect(spy.mock.calls.length).toBe(0);
		} finally {
			spy.mockRestore();
		}
	});

	it("does not interrupt recovery when console logging throws", () => {
		const spy = vi.spyOn(console, "info").mockImplementation(() => {
			throw new Error("Console unavailable");
		});
		try {
			logRealtimeEvent("items.realtime", "RECONNECTED");
			expect(spy).toHaveBeenCalledTimes(1);
		} finally {
			spy.mockRestore();
		}
	});
});

describe("quantity rule diagnostics", () => {
	it.each([
		["items.add", "Shopping item combined quantity exceeds 99."],
		["quickAdds.sendToList", "Shopping item combined quantity exceeds 99."],
		["items.changeQuantity", "Quantity cannot exceed 99."],
		["quickAdds.changeQuantity", "Quantity cannot be below 1."],
		["items.changeQuantity", "Item not found."],
		["quickAdds.changeQuantity", "Quick add item not found."],
	])(
		"logs expected RPC rejection as a warning: %s %s",
		(operation, message) => {
			expect(
				captureWithLevel(operation, { code: "P0001", message }).level,
			).toBe("warn");
		},
	);
});
