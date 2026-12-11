import { describe, expect, it, vi } from "vitest";
import {
	getHouseholdAccessToken,
	getHouseholdSessionStatus,
} from "@/app/_utils/householdSession";

const expected = { orgId: "org-a", userId: "user-a" };
const auth = {
	...expected,
	isLoaded: true,
	isSignedIn: true,
	sessionId: "session-a",
	orgRole: "org:admin",
};
const sessionState = {
	isLoaded: true,
	isSignedIn: true,
	session: { id: "session-a" },
};

describe("getHouseholdSessionStatus", () => {
	it.each(["org:admin", "admin", "org:member", "member"])(
		"allows a matching session with role %s",
		(orgRole) => {
			expect(
				getHouseholdSessionStatus({ ...auth, orgRole }, sessionState, expected),
			).toBe("ready");
		},
	);

	it.each([
		[{ isLoaded: false }, {}, {}],
		[{}, { isLoaded: false }, {}],
		[{ orgId: "org-b" }, {}, {}],
		[{ userId: "user-b" }, {}, {}],
		[{ sessionId: null }, {}, {}],
		[{}, { session: null }, {}],
		[{}, { session: { id: "session-b" } }, {}],
		[{ orgRole: null }, {}, {}],
		[{}, {}, { orgId: null }],
		[{}, {}, { userId: null }],
	])("waits for a complete and matching session (%j, %j, %j)", (a, s, e) => {
		expect(
			getHouseholdSessionStatus(
				{ ...auth, ...a },
				{ ...sessionState, ...s },
				{ ...expected, ...e },
			),
		).toBe("loading");
	});

	it("recognizes sign-out in useAuth", () => {
		expect(
			getHouseholdSessionStatus(
				{ ...auth, isSignedIn: false },
				sessionState,
				expected,
			),
		).toBe("signedOut");
	});

	it("recognizes sign-out in useSession", () => {
		expect(
			getHouseholdSessionStatus(
				auth,
				{ ...sessionState, isSignedIn: false },
				expected,
			),
		).toBe("signedOut");
	});

	it("does not enable the application for an unsupported role", () => {
		expect(
			getHouseholdSessionStatus(
				{ ...auth, orgRole: "org:viewer" },
				sessionState,
				expected,
			),
		).toBe("unsupportedRole");
	});
});

// Synthetic JWTs for expiry scheduling only, not real signed credentials.
function tokenWithLifetime(seconds) {
	const payload = btoa(JSON.stringify({ exp: Date.now() / 1000 + seconds }))
		.replace(/=/g, "")
		.replace(/\+/g, "-")
		.replace(/\//g, "_");
	return `header.${payload}.signature`;
}

describe("getHouseholdAccessToken", () => {
	it("requests a token for the intended organization", async () => {
		const token = tokenWithLifetime(60);
		const session = { getToken: vi.fn().mockResolvedValue(token) };
		expect(await getHouseholdAccessToken(session, "org-a")).toBe(token);
		expect(session.getToken).toHaveBeenCalledWith({ organizationId: "org-a" });
	});

	it("rejects missing sessions", async () => {
		await expect(getHouseholdAccessToken(null, "org-a")).rejects.toThrow(
			"Supabase access token is required.",
		);
	});

	it("rejects missing organizations before requesting a token", async () => {
		const session = { getToken: vi.fn() };
		await expect(getHouseholdAccessToken(session, null)).rejects.toThrow(
			"Supabase access token is required.",
		);
		expect(session.getToken).not.toHaveBeenCalled();
	});

	it.each([null, ""])("rejects an unavailable token (%j)", async (token) => {
		const session = { getToken: vi.fn().mockResolvedValue(token) };
		await expect(getHouseholdAccessToken(session, "org-a")).rejects.toThrow(
			"Supabase access token is required.",
		);
	});

	it("preserves token retrieval errors", async () => {
		const error = new Error("test error");
		const session = {
			getToken: vi.fn(async () => {
				throw error;
			}),
		};
		await expect(getHouseholdAccessToken(session, "org-a")).rejects.toBe(error);
	});

	it.each([20, 30, 0, -5])(
		"refreshes a token with %s seconds left",
		async (seconds) => {
			const fresh = tokenWithLifetime(60);
			const session = {
				getToken: vi.fn(({ skipCache }) =>
					Promise.resolve(skipCache ? fresh : tokenWithLifetime(seconds)),
				),
			};
			expect(await getHouseholdAccessToken(session, "org-a")).toBe(fresh);
			expect(session.getToken).toHaveBeenCalledWith({
				organizationId: "org-a",
				skipCache: true,
			});
			expect(session.getToken).toHaveBeenCalledTimes(2);
		},
	);

	it.each([
		"malformed",
		"header.bm90LWpzb24.signature",
		"header.e30.signature",
	])("refreshes an unreadable expiry (%s)", async (token) => {
		const fresh = tokenWithLifetime(60);
		const session = {
			getToken: vi.fn(({ skipCache }) =>
				Promise.resolve(skipCache ? fresh : token),
			),
		};
		expect(await getHouseholdAccessToken(session, "org-a")).toBe(fresh);
	});

	it.each([null, "malformed", tokenWithLifetime(5)])(
		"rejects an unusable refreshed token",
		async (fresh) => {
			const session = {
				getToken: vi.fn(({ skipCache }) =>
					Promise.resolve(skipCache ? fresh : tokenWithLifetime(10)),
				),
			};
			await expect(getHouseholdAccessToken(session, "org-a")).rejects.toThrow(
				"Supabase access token is required.",
			);
		},
	);

	it("shares concurrent token requests for one household", async () => {
		const fresh = tokenWithLifetime(60);
		const session = {
			getToken: vi.fn(({ skipCache }) =>
				Promise.resolve(skipCache ? fresh : tokenWithLifetime(10)),
			),
		};
		expect(
			await Promise.all([
				getHouseholdAccessToken(session, "org-a"),
				getHouseholdAccessToken(session, "org-a"),
			]),
		).toEqual([fresh, fresh]);
		expect(session.getToken).toHaveBeenCalledTimes(2);
	});

	it("keeps concurrent households separate", async () => {
		const session = {
			getToken: vi.fn().mockResolvedValue(tokenWithLifetime(60)),
		};
		await Promise.all([
			getHouseholdAccessToken(session, "org-a"),
			getHouseholdAccessToken(session, "org-b"),
		]);
		expect(session.getToken).toHaveBeenCalledWith({ organizationId: "org-a" });
		expect(session.getToken).toHaveBeenCalledWith({ organizationId: "org-b" });
		expect(session.getToken).toHaveBeenCalledTimes(2);
	});

	it("keeps concurrent sessions separate", async () => {
		const first = {
			getToken: vi.fn().mockResolvedValue(tokenWithLifetime(60)),
		};
		const second = {
			getToken: vi.fn().mockResolvedValue(tokenWithLifetime(60)),
		};
		await Promise.all([
			getHouseholdAccessToken(first, "org-a"),
			getHouseholdAccessToken(second, "org-a"),
		]);
		expect(first.getToken).toHaveBeenCalledTimes(1);
		expect(second.getToken).toHaveBeenCalledTimes(1);
	});

	it("does not retain a completed token request", async () => {
		const session = {
			getToken: vi.fn().mockResolvedValue(tokenWithLifetime(60)),
		};
		await getHouseholdAccessToken(session, "org-a");
		await getHouseholdAccessToken(session, "org-a");
		expect(session.getToken).toHaveBeenCalledTimes(2);
	});

	it("releases failed refreshes and permits a later retry", async () => {
		const error = new Error("test refresh failure");
		const fresh = tokenWithLifetime(60);
		let fail = true;
		const session = {
			getToken: vi.fn(async ({ skipCache }) => {
				if (!skipCache) return tokenWithLifetime(10);
				if (fail) throw error;
				return fresh;
			}),
		};
		await expect(getHouseholdAccessToken(session, "org-a")).rejects.toBe(error);
		fail = false;
		expect(await getHouseholdAccessToken(session, "org-a")).toBe(fresh);
	});
});
