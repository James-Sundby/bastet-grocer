"use client";

import { useId, useMemo, useState } from "react";
import {
	compareItemCategories,
	compareItemNames,
} from "@/app/_utils/itemSorting.js";
import ItemCard from "../molecules/itemCard.js";

export default function ItemCardList({
	items,
	pendingOperationFor,
	onDelete,
	onStatusChange,
	onAdd,
	targetListTitle,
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
				return Number(Boolean(a.completed)) - Number(Boolean(b.completed));
			}

			return sortBy === "name"
				? compareItemNames(a, b)
				: compareItemCategories(a, b);
		});
	}, [items, sortBy, isQuickAdd]);

	const emptyTitle = isQuickAdd ? "No quick adds yet" : "No items yet";
	const emptyMessage = isQuickAdd
		? "Add a few common groceries to speed up future lists."
		: "Add your first grocery item above.";

	return (
		<section className="flex w-full flex-col gap-3">
			<fieldset className="flex w-full gap-1 rounded-box border border-base-300 bg-base-200 p-1">
				<legend className="sr-only">Sort items by</legend>
				{[
					{ value: "category", label: "Department" },
					{ value: "name", label: "Name" },
				].map(({ value, label }) => (
					<label
						key={value}
						className="flex min-w-0 flex-1 cursor-pointer items-center justify-center rounded-field px-3 py-2 font-bold text-base-content/75 has-checked:bg-neutral has-checked:text-neutral-content has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-content"
					>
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
					<p className="mt-1 text-sm">{emptyMessage}</p>
				</div>
			) : (
				<ul className="flex flex-col gap-3">
					{itemsData.map((item) => (
						<ItemCard
							key={item.id}
							{...item}
							note={item.note ?? ""}
							variant={variant}
							pendingOperation={pendingOperationFor?.(item.id)}
							onDelete={onDelete}
							onStatusChange={onStatusChange}
							onAdd={onAdd}
							targetListTitle={targetListTitle}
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
