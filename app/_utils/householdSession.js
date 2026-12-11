import { getHouseholdPermissions } from "./householdPermissions";

// The server's initial rows must never be mounted for a different client
// identity. Clerk can temporarily be unloaded during organization changes.
export function getHouseholdSessionStatus(auth, sessionState, expected) {
	if (!auth.isLoaded || !sessionState.isLoaded) return "loading";
	if (!auth.isSignedIn || !sessionState.isSignedIn) return "signedOut";

	if (
		!expected.orgId ||
		!expected.userId ||
		auth.orgId !== expected.orgId ||
		auth.userId !== expected.userId ||
		!auth.sessionId ||
		sessionState.session?.id !== auth.sessionId ||
		!auth.orgRole
	) {
		return "loading";
	}

	return getHouseholdPermissions(auth.orgRole).canContribute
		? "ready"
		: "unsupportedRole";
}

// Keep enough token lifetime for the next Realtime heartbeat and network delay.
const MIN_TOKEN_LIFETIME_SECONDS = 30;
const pendingTokens = new WeakMap();

function hasSufficientLifetime(token) {
	if (typeof token !== "string") return false;

	try {
		const parts = token.split(".");
		if (parts.length !== 3 || !parts[1]) return false;

		// Read expiry only; Supabase still verifies the signature and claims.
		const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
		const { exp } = JSON.parse(atob(payload));
		return (
			typeof exp === "number" &&
			Number.isFinite(exp) &&
			exp - Date.now() / 1000 > MIN_TOKEN_LIFETIME_SECONDS
		);
	} catch {
		return false;
	}
}

async function requestHouseholdToken(session, orgId) {
	const token = await session.getToken({ organizationId: orgId });
	if (!token) throw new Error("Supabase access token is required.");
	if (hasSufficientLifetime(token)) return token;

	const freshToken = await session.getToken({
		organizationId: orgId,
		skipCache: true,
	});

	if (!hasSufficientLifetime(freshToken)) {
		throw new Error("Supabase access token is required.");
	}

	return freshToken;
}

// Share concurrent requests only within the same session and household.
// Do not store tokens beyond the lifetime of the in-flight request.
export async function getHouseholdAccessToken(session, orgId) {
	if (!session || !orgId) {
		throw new Error("Supabase access token is required.");
	}

	let requests = pendingTokens.get(session);
	if (!requests) {
		requests = new Map();
		pendingTokens.set(session, requests);
	}

	const pending = requests.get(orgId);
	if (pending) return pending;

	const request = requestHouseholdToken(session, orgId);
	requests.set(orgId, request);

	try {
		return await request;
	} finally {
		requests.delete(orgId);
	}
}
