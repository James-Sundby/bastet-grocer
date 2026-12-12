import { Suspense } from "react";

import ShoppingListData from "@/app/_features/shopping-list/shoppingListData.js";
import { GroceryPageSkeleton } from "@/app/components/skeletons/groceryPageSkeleton";

export default function ShoppingListPage({ searchParams }) {
	return (
		<Suspense fallback={<GroceryPageSkeleton variant="shopping-list" />}>
			<ShoppingListData searchParams={searchParams} />
		</Suspense>
	);
}
