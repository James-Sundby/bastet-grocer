"use client";

import { useEffect } from "react";
import { logError } from "@/app/_utils/logger";
import GroceryPageShell from "@/app/components/templates/groceryPageShell";
import PageLoadAlert from "./pageLoadAlert";

export default function PageErrorFallback({ error, operation, title }) {
	useEffect(() => {
		logError(operation, error);
	}, [operation, error]);

	return (
		<GroceryPageShell>
			<PageLoadAlert
				title={title}
				message="Something went wrong while loading this page. Please try again."
			/>
		</GroceryPageShell>
	);
}
