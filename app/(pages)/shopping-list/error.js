"use client";

import PageErrorFallback from "@/app/components/molecules/pageErrorFallback";

export default function ErrorPage({ error }) {
	return (
		<PageErrorFallback
			error={error}
			operation="shoppingList.routeError"
			title="Couldn't load your shopping list"
		/>
	);
}
