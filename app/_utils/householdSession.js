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

// Never let a missing session token silently fall back to anonymous access.
// Binding the token to the intended organization also prevents a delayed
// operation from accidentally using the newly selected organization's token.
export async function getHouseholdAccessToken(session, orgId) {
	if (!session || !orgId) {
		throw new Error("Supabase access token is required.");
	}

	const token = await session.getToken({ organizationId: orgId });
	if (!token) {
		throw new Error("Supabase access token is required.");
	}

	return token;
}
