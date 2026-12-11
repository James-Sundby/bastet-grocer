"use client";

import { useMemo, useState } from "react";
import {
	compareItemCategories,
	compareItemNames,
} from "@/app/_utils/itemSorting.js";
import CategoryBadge from "@/app/components/atoms/categoryBadge";
import {
	SortAscIcon,
	SortDescIcon,
	SortIcon,
} from "@/app/components/atoms/icons";
import QuantityStepper from "@/app/components/molecules/quantityStepper";

function SortButton({ children, sortKey, currentSort, onSort }) {
	const isActive = currentSort.key === sortKey;
	const indicator = isActive ? (
		currentSort.direction === "asc" ? (
			<SortAscIcon size="size-3" />
		) : (
			<SortDescIcon size="size-3" />
		)
	) : (
		<SortIcon size="size-3" />
	);

	return (
		<button
			type="button"
			className={`inline-flex items-center gap-1 font-bold transition-colors hover:text-base-content ${
				isActive ? "text-primary-content" : "text-base-content/75"
			}`}
			onClick={() => onSort(sortKey)}
		>
			<span>{children}</span>

			<span
				className={`inline-block w-4 text-center ${
					isActive ? "text-primary-content" : "text-base-content/50"
				}`}
				aria-hidden="true"
			>
				{indicator}
			</span>
		</button>
	);
}

export default function ItemTable({
	title,
	description,
	items,
	pendingOperationFor,
	selectedItemId,
	onSelectItem,
	onChangeQuantity,

	statusColumn = null,
	actionColumn = null,
	headerActions = null,

	emptyTitle = "No items yet",
	emptyMessage = "Add your first item using the panel on the left.",

	defaultSort = {
		key: "category",
		direction: "asc",
	},
}) {
	const [sort, setSort] = useState(defaultSort);

	const sortedItems = useMemo(() => {
		const nextItems = [...items];

		nextItems.sort((a, b) => {
			let comparison = 0;

			switch (sort.key) {
				case "status":
					comparison = statusColumn
						? Number(statusColumn.getChecked(a)) -
							Number(statusColumn.getChecked(b))
						: 0;
					break;

				case "name":
					comparison = compareItemNames(a, b);
					break;

				case "category":
					comparison = compareItemCategories(a, b);
					break;

				case "quantity":
					comparison = a.quantity - b.quantity;
					break;

				default:
					comparison = 0;
			}

			if (comparison === 0 && sort.key !== "name") {
				comparison = compareItemNames(a, b);
			}

			return sort.direction === "asc" ? comparison : -comparison;
		});

		return nextItems;
	}, [items, sort, statusColumn]);

	const handleSort = (key) => {
		setSort((current) => {
			if (current.key === key) {
				return {
					key,
					direction: current.direction === "asc" ? "desc" : "asc",
				};
			}

			return {
				key,
				direction: "asc",
			};
		});
	};

	const ariaSortFor = (key) => {
		if (sort.key !== key) {
			return "none";
		}

		return sort.direction === "asc" ? "ascending" : "descending";
	};

	return (
		<section className="flex min-h-0 min-w-0 flex-col bg-base-100">
			<header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-base-300 p-4 xl:p-6">
				<div className="min-w-0 flex-1 basis-48">
					<h1 className="wrap-break-word text-3xl font-bold leading-tight">
						{title}
					</h1>

					{description && (
						<div className="mt-1 text-sm text-base-content/60">
							{description}
						</div>
					)}
				</div>

				{headerActions && <div className="min-w-0">{headerActions}</div>}
			</header>

			{sortedItems.length === 0 ? (
				<div className="flex flex-1 items-center justify-center p-6 text-center text-base-content/60">
					<div>
						<p className="font-semibold">{emptyTitle}</p>

						<p className="mt-1 text-sm">{emptyMessage}</p>
					</div>
				</div>
			) : (
				<div className="min-h-0 flex-1 overflow-auto bg-base-100">
					<table
						className={`table table-zebra w-full table-fixed [&_th]:px-3 [&_th]:py-3 [&_td]:px-3 [&_td]:py-3 [&_td]:align-middle [&_th:first-child]:pl-4 [&_td:first-child]:pl-4 [&_th:last-child]:pr-4 [&_td:last-child]:pr-4 xl:[&_th:first-child]:pl-6 xl:[&_td:first-child]:pl-6 xl:[&_th:last-child]:pr-6 xl:[&_td:last-child]:pr-6 ${actionColumn ? "min-w-[42rem]" : "min-w-[40rem]"}`}
					>
						<thead>
							<tr className="border-b border-base-300">
								{statusColumn && (
									<th
										className="sticky top-0 z-10 w-28 bg-base-100 text-center"
										aria-sort={ariaSortFor("status")}
									>
										<SortButton
											sortKey="status"
											currentSort={sort}
											onSort={handleSort}
										>
											{statusColumn.label ?? "Status"}
										</SortButton>
									</th>
								)}

								<th
									className="sticky top-0 z-10 bg-base-100"
									aria-sort={ariaSortFor("name")}
								>
									<SortButton
										sortKey="name"
										currentSort={sort}
										onSort={handleSort}
									>
										Item
									</SortButton>
								</th>

								<th
									className="sticky top-0 z-10 w-36 bg-base-100"
									aria-sort={ariaSortFor("category")}
								>
									<SortButton
										sortKey="category"
										currentSort={sort}
										onSort={handleSort}
									>
										Department
									</SortButton>
								</th>

								<th
									className="sticky top-0 z-10 w-36 bg-base-100 text-center"
									aria-sort={ariaSortFor("quantity")}
								>
									<SortButton
										sortKey="quantity"
										currentSort={sort}
										onSort={handleSort}
									>
										Qty
									</SortButton>
								</th>

								{actionColumn && (
									<th
										className={`sticky top-0 z-10 bg-base-100 text-center ${actionColumn.widthClass ?? ""}`}
									>
										{actionColumn.label}
									</th>
								)}

								<th className="sticky top-0 z-10 w-28 bg-base-100">
									<span className="sr-only">Edit</span>
								</th>
							</tr>
						</thead>

						<tbody className="[&>tr:last-child>td]:border-b [&>tr:last-child>td]:border-base-300">
							{sortedItems.map((item) => {
								const isSelected = item.id === selectedItemId;
								const isPending = Boolean(pendingOperationFor?.(item.id));

								const isChecked = statusColumn
									? statusColumn.getChecked(item)
									: false;

								return (
									<tr
										key={item.id}
										aria-busy={isPending}
										className={isChecked ? "text-base-content/50" : ""}
									>
										{statusColumn && (
											<td className="text-center">
												<input
													type="checkbox"
													className="checkbox checkbox-primary checkbox-sm"
													checked={isChecked}
													disabled={isPending}
													onChange={(event) =>
														statusColumn.onChange(item.id, event.target.checked)
													}
													aria-label={
														statusColumn.getAriaLabel?.(item) ??
														`Toggle ${item.name}`
													}
												/>
											</td>
										)}

										<td>
											<button
												type="button"
												className="block w-full min-w-0 wrap-break-word text-left"
												onClick={() => onSelectItem(item.id)}
												disabled={isPending}
											>
												<span
													className={`block wrap-break-word font-semibold ${
														isChecked ? "line-through" : ""
													} ${isSelected ? "text-primary-content" : ""}`}
												>
													{item.name}
												</span>

												{item.note && (
													<span className="mt-1 block wrap-break-word text-sm text-base-content/60">
														{item.note}
													</span>
												)}
											</button>
										</td>

										<td>
											<CategoryBadge category={item.category} />
										</td>

										<td>
											<div className="flex justify-center">
												<QuantityStepper
													quantity={item.quantity}
													disabled={isPending}
													size="sm"
													label={`${item.name} quantity`}
													onDecrease={() => onChangeQuantity(item, -1)}
													onIncrease={() => onChangeQuantity(item, 1)}
												/>
											</div>
										</td>

										{actionColumn && (
											<td className="text-center">
												{actionColumn.render(item)}
											</td>
										)}

										<td className="text-center">
											<button
												type="button"
												className={`btn btn-sm w-full ${
													isSelected ? "btn-neutral" : "btn-soft btn-neutral"
												}`}
												onClick={() => onSelectItem(item.id)}
												disabled={isPending}
												aria-label={
													isSelected
														? `Close editor for ${item.name}`
														: `Edit ${item.name}`
												}
											>
												{isSelected ? "Close" : "Edit"}
											</button>
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			)}
		</section>
	);
}
