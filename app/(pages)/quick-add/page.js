import { Suspense } from "react";

import QuickAddData from "@/app/_features/quick-add/quickAddData";
import { GroceryPageSkeleton } from "@/app/components/skeletons/groceryPageSkeleton";

export default function QuickAddPage() {
	return (
		<Suspense fallback={<GroceryPageSkeleton variant="quick-add" />}>
			<QuickAddData />
		</Suspense>
	);
}
