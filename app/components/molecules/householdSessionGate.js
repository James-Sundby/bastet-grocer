"use client";

import { useAuth, useSession } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import { getHouseholdSessionStatus } from "@/app/_utils/householdSession";
import { logError } from "@/app/_utils/logger";
import { GroceryPageSkeleton } from "../skeletons/groceryPageSkeleton";
import GroceryPageShell from "../templates/groceryPageShell";
import PageLoadAlert from "./pageLoadAlert";

const SESSION_WAIT_MS = 8000;

function SessionAlert({ title, message }) {
	return (
		<GroceryPageShell>
			<PageLoadAlert title={title} message={message} />
		</GroceryPageShell>
	);
}

function WaitingForSession({ variant }) {
	const [timedOut, setTimedOut] = useState(false);

	useEffect(() => {
		const timer = window.setTimeout(() => {
			logError(
				"household.session",
				new Error("Household session is not ready."),
			);
			setTimedOut(true);
		}, SESSION_WAIT_MS);

		return () => window.clearTimeout(timer);
	}, []);

	if (timedOut) {
		return (
			<SessionAlert
				title="Couldn't connect to your household"
				message="Your household session is taking longer than expected. Try again or select your household using the menu above."
			/>
		);
	}

	return <GroceryPageSkeleton variant={variant} />;
}

export default function HouseholdSessionGate({
	orgId,
	userId,
	variant,
	children,
}) {
	const auth = useAuth();
	const sessionState = useSession();
	const status = getHouseholdSessionStatus(auth, sessionState, {
		orgId,
		userId,
	});

	if (status === "signedOut") {
		return (
			<SessionAlert
				title="Sign in required"
				message="Your session has ended. Try again to sign in."
			/>
		);
	}

	if (status === "unsupportedRole") {
		return (
			<SessionAlert
				title="Household access unavailable"
				message="A household administrator or member role is required. Select another household or contact your administrator."
			/>
		);
	}

	if (status !== "ready") {
		return <WaitingForSession key={`${orgId}:${userId}`} variant={variant} />;
	}

	return children({ session: sessionState.session, orgRole: auth.orgRole });
}
