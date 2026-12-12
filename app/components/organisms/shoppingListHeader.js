import Link from "next/link";
import { buildListHref } from "@/app/_utils/listSelection";

export default function ShoppingListHeader({
	activeList,
	activeListId,
	isShoppingMode,
	remainingCount,
	completedCount,
	onToggleShoppingMode,
	listManager,
}) {
	return (
		<section className="flex w-full flex-col gap-4 rounded-box border border-base-300 bg-base-100 p-4 text-center">
			<div className="flex min-w-0 flex-col gap-1">
				<p className="text-sm font-semibold text-base-content/70">
					{isShoppingMode ? "Shopping Mode" : "Shopping List"}
				</p>
				<h1 className="wrap-break-word text-3xl font-bold leading-tight">
					{activeList?.title ?? "Shopping List"}
				</h1>

				{!isShoppingMode && (
					<p className="text-sm text-base-content/75">
						Add groceries, check them off as you shop, and keep your list synced
						across devices.
					</p>
				)}

				{isShoppingMode && (
					<p className="text-sm text-base-content/75">
						{remainingCount} left · {completedCount} checked
					</p>
				)}
			</div>

			<div className="flex flex-col gap-2">
				<button
					type="button"
					className={`btn btn-lg h-auto min-h-12 px-4 py-3 whitespace-normal ${
						isShoppingMode ? "btn-neutral" : "btn-primary"
					}`}
					onClick={onToggleShoppingMode}
				>
					{isShoppingMode ? "Exit Shopping Mode" : "Start Shopping"}
				</button>

				{!isShoppingMode && (
					<div
						className={`grid gap-2 ${listManager ? "grid-cols-2" : "grid-cols-1"}`}
					>
						<Link
							href={buildListHref("/quick-add", activeListId)}
							className="btn btn-soft btn-neutral h-auto min-h-12 min-w-0 px-3 py-2 whitespace-normal"
						>
							Go to Quick Adds
						</Link>

						{listManager}
					</div>
				)}
			</div>
		</section>
	);
}
