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

describe("getHouseholdAccessToken", () => {
	it("requests a token for the intended organization", async () => {
		const session = { getToken: vi.fn().mockResolvedValue("test-token") };
		expect(await getHouseholdAccessToken(session, "org-a")).toBe("test-token");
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
});
