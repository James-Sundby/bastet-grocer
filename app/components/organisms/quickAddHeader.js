import Link from "next/link";
import { buildListHref } from "@/app/_utils/listSelection";

export default function QuickAddHeader({ activeListId, activeList }) {
	return (
		<section className="flex w-full flex-col gap-4 rounded-box border border-base-300 bg-base-100 p-4 text-center">
			<div className="flex flex-col gap-1">
				<h1 className="text-3xl font-bold leading-tight">Quick Adds</h1>

				<p className="text-sm text-base-content/75">
					Save frequently purchased items and add them to your shopping list
					with one tap.
				</p>
			</div>

			<div className="flex flex-col gap-3 border-t border-base-300 pt-4">
				<div className="flex flex-col gap-1">
					<p className="text-sm font-medium text-base-content/60">Adding to</p>

					<h2 className="wrap-break-word text-2xl font-bold leading-tight">
						{activeList?.title ?? "No list selected"}
					</h2>
				</div>

				<Link
					href={buildListHref("/shopping-list", activeListId)}
					className="btn btn-soft btn-neutral h-auto min-h-12 w-full px-3 py-2 whitespace-normal"
				>
					Go to Shopping List
				</Link>
			</div>
		</section>
	);
}
