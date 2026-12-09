function PageIntroSkeleton() {
	return (
		<section className="w-full rounded-box border border-base-300 bg-base-100 p-4">
			<div className="flex flex-col gap-3">
				<div className="skeleton mx-auto h-8 w-48" />
				<div className="skeleton mx-auto h-4 w-full max-w-sm" />
				<div className="skeleton mx-auto h-4 w-3/4 max-w-xs" />
				<div className="skeleton mt-1 h-12 w-full" />
			</div>
		</section>
	);
}

function NewItemFormSkeleton() {
	return (
		<section className="w-full rounded-box">
			<div className="skeleton h-12 w-full" />
		</section>
	);
}

function SortBarSkeleton() {
	return (
		<section className="w-full rounded-box">
			<div className="grid grid-cols-2 gap-1 rounded-box border border-base-300 bg-base-200 p-1">
				<div className="skeleton h-10 rounded-field" />
				<div className="skeleton h-10 rounded-field" />
			</div>
		</section>
	);
}

function ItemCardSkeleton() {
	return (
		<article className="card card-sm w-full border border-base-300 bg-base-100 shadow-sm">
			<div className="card-body gap-3 p-4">
				<div className="flex items-start justify-between gap-3">
					<div className="flex min-w-0 flex-1 items-start gap-3">
						<div className="skeleton h-10 w-10 shrink-0 rounded-box" />

						<div className="flex min-w-0 flex-1 flex-col gap-2">
							<div className="skeleton h-7 w-3/4" />

							<div className="flex gap-2">
								<div className="skeleton h-6 w-16 rounded-field" />
								<div className="skeleton h-6 w-24 rounded-field" />
							</div>
						</div>
					</div>

					<div className="skeleton h-10 w-10 shrink-0 rounded-box" />
				</div>
			</div>
		</article>
	);
}

export function GroceryPageSkeleton() {
	return (
		<main className="flex flex-1 flex-col items-center bg-base-200 px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] md:px-8 md:pt-8 md:pb-[calc(env(safe-area-inset-bottom)+2rem)]">
			<div className="flex w-full max-w-xl flex-1 flex-col gap-4">
				<p className="sr-only" role="status">
					Loading grocery page…
				</p>

				<PageIntroSkeleton />
				<NewItemFormSkeleton />
				<SortBarSkeleton />

				<div className="flex w-full flex-col gap-3">
					<ItemCardSkeleton />
					<ItemCardSkeleton />
					<ItemCardSkeleton />
				</div>
			</div>
		</main>
	);
}
