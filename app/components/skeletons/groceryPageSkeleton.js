import GroceryPageShell from "../templates/groceryPageShell";

function Placeholder({ className = "" }) {
	return <div className={`skeleton motion-reduce:animate-none ${className}`} />;
}

function MobileHeaderSkeleton({ isQuickAdd }) {
	return (
		<section className="flex w-full flex-col gap-4 rounded-box border border-base-300 bg-base-100 p-4">
			<div className="flex min-w-0 flex-col items-center gap-1">
				{!isQuickAdd && <Placeholder className="h-5 w-24" />}
				<Placeholder className="h-9 w-48 max-w-full" />
				<Placeholder className="h-5 w-full max-w-sm" />
				<Placeholder className="h-5 w-3/4 max-w-xs" />
			</div>

			{isQuickAdd ? (
				<div className="flex flex-col gap-3 border-t border-base-300 pt-4">
					<div className="flex flex-col items-center gap-1">
						<Placeholder className="h-5 w-20" />
						<Placeholder className="h-8 w-44 max-w-full" />
					</div>
					<Placeholder className="h-12 w-full rounded-field" />
				</div>
			) : (
				<div className="flex flex-col gap-2">
					<Placeholder className="h-12 w-full rounded-field" />
					<div className="grid grid-cols-2 gap-2">
						<Placeholder className="h-12 rounded-field" />
						<Placeholder className="h-12 rounded-field" />
					</div>
				</div>
			)}
		</section>
	);
}

function MobileItemSkeleton({ isQuickAdd, nameWidth, hasNote = false }) {
	return (
		<li>
			<article className="card card-sm border border-base-300 bg-base-100 shadow-sm">
				<div className="card-body gap-3 p-4">
					<div className="flex items-start justify-between gap-3">
						<div className="min-w-0 flex-1">
							<div className="flex items-start gap-3">
								{!isQuickAdd && (
									<Placeholder className="size-8 shrink-0 rounded-selector" />
								)}
								<div className="min-w-0 flex-1">
									<Placeholder className={`h-8 ${nameWidth}`} />
									<div className="mt-2 flex flex-wrap gap-2">
										<Placeholder className="h-6 w-14 max-w-full rounded-field" />
										<Placeholder className="h-6 w-20 max-w-full rounded-field" />
									</div>
									{hasNote && (
										<Placeholder className="mt-2 h-5 w-full max-w-40" />
									)}
								</div>
							</div>
						</div>
						<div className="flex shrink-0 items-center gap-2">
							{isQuickAdd && (
								<Placeholder className="h-10 w-16 rounded-field" />
							)}
							<Placeholder className="size-10 rounded-field" />
						</div>
					</div>
				</div>
			</article>
		</li>
	);
}

function MobileGrocerySkeleton({ isQuickAdd }) {
	return (
		<div className="flex w-full flex-col gap-4 lg:hidden" aria-hidden="true">
			<MobileHeaderSkeleton isQuickAdd={isQuickAdd} />
			<Placeholder className="h-12 w-full rounded-field" />
			<section className="flex w-full flex-col gap-3">
				<div className="flex w-full gap-1 rounded-box border border-base-300 bg-base-200 p-1">
					<Placeholder className="h-10 min-w-0 flex-1 rounded-field" />
					<Placeholder className="h-10 min-w-0 flex-1 rounded-field" />
				</div>
				<ul className="flex flex-col gap-3">
					<MobileItemSkeleton
						isQuickAdd={isQuickAdd}
						nameWidth="w-3/4"
						hasNote
					/>
					<MobileItemSkeleton isQuickAdd={isQuickAdd} nameWidth="w-1/2" />
					<MobileItemSkeleton isQuickAdd={isQuickAdd} nameWidth="w-2/3" />
				</ul>
			</section>
		</div>
	);
}

function FieldSkeleton({ labelWidth = "w-20", fieldHeight = "h-10" }) {
	return (
		<div className="flex min-w-0 flex-col gap-1">
			<Placeholder className={`h-5 max-w-full ${labelWidth}`} />
			<Placeholder className={`w-full rounded-field ${fieldHeight}`} />
		</div>
	);
}

function DesktopSidebarSkeleton({ isQuickAdd }) {
	return (
		<aside className="min-h-0 min-w-0 overflow-y-auto border-r border-base-300 bg-base-100">
			<div className="flex min-h-full flex-col gap-6 p-4 xl:p-6">
				<div className="flex min-w-0 flex-col gap-3">
					<div className="flex flex-col gap-1">
						<Placeholder className={`h-7 ${isQuickAdd ? "w-40" : "w-24"}`} />
						<Placeholder className="h-5 w-full" />
						<Placeholder className="h-5 w-2/3" />
					</div>
					<FieldSkeleton />
					<div className="grid min-w-0 items-start gap-3 grid-cols-1 xl:grid-cols-[5rem_minmax(0,1fr)]">
						<FieldSkeleton labelWidth="w-16" />
						<FieldSkeleton labelWidth="w-16" />
					</div>
					<FieldSkeleton labelWidth="w-24" fieldHeight="h-24" />
					<Placeholder className="h-10 w-full rounded-field" />
				</div>
				<div className="mt-auto border-t border-base-300 pt-4">
					{isQuickAdd ? (
						<div className="flex flex-col gap-3">
							<div className="flex flex-col gap-1">
								<Placeholder className="h-5 w-40 max-w-full" />
								<Placeholder className="h-7 w-3/4" />
							</div>
							<Placeholder className="h-10 w-full rounded-field" />
						</div>
					) : (
						<div className="grid gap-2">
							<Placeholder className="h-10 w-full rounded-field" />
							<Placeholder className="h-12 w-full rounded-field" />
						</div>
					)}
				</div>
			</div>
		</aside>
	);
}

function DesktopTableSkeleton({ isQuickAdd }) {
	return (
		<section className="flex min-h-0 min-w-0 flex-col bg-base-100">
			<header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-base-300 p-4 xl:p-6">
				<div className="min-w-0 flex-1 basis-48">
					<Placeholder className="h-9 w-48 max-w-full" />
					<Placeholder className="mt-1 h-5 w-24" />
					{isQuickAdd && (
						<>
							<Placeholder className="mt-3 h-5 w-40 max-w-full" />
							<Placeholder className="h-7 w-44 max-w-full" />
						</>
					)}
				</div>
			</header>
			<div className="min-h-0 flex-1 overflow-auto bg-base-100">
				<table
					className={`table table-zebra w-full table-fixed [&_th]:px-3 [&_th]:py-3 [&_td]:px-3 [&_td]:py-3 [&_td]:align-middle [&_th:first-child]:pl-4 [&_td:first-child]:pl-4 [&_th:last-child]:pr-4 [&_td:last-child]:pr-4 xl:[&_th:first-child]:pl-6 xl:[&_td:first-child]:pl-6 xl:[&_th:last-child]:pr-6 xl:[&_td:last-child]:pr-6 ${isQuickAdd ? "min-w-[42rem]" : "min-w-[40rem]"}`}
				>
					<thead>
						<tr className="border-b border-base-300">
							{!isQuickAdd && (
								<th className="sticky top-0 z-10 w-28 bg-base-100 text-center">
									Status
								</th>
							)}
							<th className="sticky top-0 z-10 bg-base-100">Item</th>
							<th className="sticky top-0 z-10 w-36 bg-base-100">Department</th>
							<th className="sticky top-0 z-10 w-36 bg-base-100 text-center">
								Qty
							</th>
							{isQuickAdd && (
								<th className="sticky top-0 z-10 w-32 bg-base-100 text-center">
									Add to List
								</th>
							)}
							<th className="sticky top-0 z-10 w-28 bg-base-100">
								<span className="sr-only">Edit</span>
							</th>
						</tr>
					</thead>
					<tbody className="[&>tr:last-child>td]:border-b [&>tr:last-child>td]:border-base-300">
						{["w-3/4", "w-1/2", "w-2/3", "w-4/5", "w-3/5", "w-full"].map(
							(nameWidth) => (
								<tr key={nameWidth}>
									{!isQuickAdd && (
										<td>
											<Placeholder className="mx-auto size-5 rounded-selector" />
										</td>
									)}
									<td>
										<Placeholder className={`h-5 ${nameWidth}`} />
									</td>
									<td>
										<Placeholder className="h-6 w-24 max-w-full rounded-field" />
									</td>
									<td>
										<div className="mx-auto flex w-full max-w-28 gap-1">
											<Placeholder className="size-8 shrink-0 rounded-field" />
											<Placeholder className="h-8 min-w-0 flex-1 rounded-field" />
											<Placeholder className="size-8 shrink-0 rounded-field" />
										</div>
									</td>
									{isQuickAdd && (
										<td>
											<Placeholder className="h-8 w-full rounded-field" />
										</td>
									)}
									<td>
										<Placeholder className="h-8 w-full rounded-field" />
									</td>
								</tr>
							),
						)}
					</tbody>
				</table>
			</div>
		</section>
	);
}

export function GroceryPageSkeleton({ variant = "shopping-list" }) {
	const isQuickAdd = variant === "quick-add";

	return (
		<GroceryPageShell width="shopping" desktopMode="workspace">
			<p className="sr-only" role="status">
				{isQuickAdd ? "Loading quick adds…" : "Loading shopping list…"}
			</p>
			<MobileGrocerySkeleton isQuickAdd={isQuickAdd} />
			<div className="hidden min-h-0 w-full flex-1 lg:block" aria-hidden="true">
				<div className="grid h-full min-h-0 min-w-0 grid-cols-[17rem_minmax(0,1fr)] overflow-hidden rounded-box border border-base-300 bg-base-100 xl:grid-cols-[20rem_minmax(0,1fr)]">
					<DesktopSidebarSkeleton isQuickAdd={isQuickAdd} />
					<DesktopTableSkeleton isQuickAdd={isQuickAdd} />
				</div>
			</div>
		</GroceryPageShell>
	);
}
