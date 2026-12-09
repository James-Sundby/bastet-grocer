"use client";

import { useId, useMemo, useState } from "react";

import ItemCard from "../molecules/itemCard.js";

export default function ItemList({
	items,
	onDelete,
	onStatusChange,
	onAdd,
	onIncrement,
	onDecrement,
	onUpdate,
	variant = "list",
}) {
	const [sortBy, setSortBy] = useState("category");
	const sortGroupId = useId();

	const isQuickAdd = variant === "quick-add";

	const itemsData = useMemo(() => {
		return [...items].sort((a, b) => {
			if (!isQuickAdd && Boolean(a.completed) !== Boolean(b.completed)) {
				return Number(a.completed) - Number(b.completed);
			}

			if (sortBy === "name") {
				return a.name.localeCompare(b.name, undefined, {
					sensitivity: "base",
				});
			}

			if (sortBy === "category") {
				const categoryComparison = a.category.localeCompare(
					b.category,
					undefined,
					{ sensitivity: "base" },
				);

				if (categoryComparison !== 0) return categoryComparison;

				return a.name.localeCompare(b.name, undefined, {
					sensitivity: "base",
				});
			}

			return 0;
		});
	}, [items, sortBy, isQuickAdd]);

	const emptyTitle = isQuickAdd ? "No quick adds yet" : "No items yet";
	const emptyMessage = isQuickAdd
		? "Add a few common groceries to speed up future lists."
		: "Add your first grocery item above.";

	return (
		<section className="w-full space-y-4">
			<fieldset className="flex w-full gap-2 rounded-box bg-base-300 p-2">
				<legend className="sr-only">Sort items by</legend>
				{[
					{ value: "category", label: "Department" },
					{ value: "name", label: "Name" },
				].map(({ value, label }) => (
					<label key={value} className="flex min-w-0 flex-1 cursor-pointer items-center justify-center rounded-field px-4 py-2 font-bold has-checked:bg-base-100 has-focus-visible:outline-2 has-focus-visible:outline-primary">
						<input
							type="radio"
							name={`${sortGroupId}-sort-options`}
							className="sr-only"
							value={value}
							checked={sortBy === value}
							onChange={() => setSortBy(value)}
						/>
						{label}
					</label>
				))}
			</fieldset>

			{itemsData.length === 0 ? (
				<div className="rounded-box border border-dashed border-base-300 bg-base-100 p-6 text-center text-base-content/70">
					<p className="font-semibold">{emptyTitle}</p>
					<p className="text-sm">{emptyMessage}</p>
				</div>
			) : (
				<ul className="flex flex-col gap-3">
					{itemsData.map((item) => (
						<ItemCard
							key={item.id}
							{...item}
							note={item.note ?? ""}
							variant={variant}
							onDelete={onDelete}
							onStatusChange={onStatusChange}
							onAdd={onAdd}
							onIncrement={onIncrement}
							onDecrement={onDecrement}
							onUpdate={onUpdate}
						/>
					))}
				</ul>
			)}
		</section>
	);
}
