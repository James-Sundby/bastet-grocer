"use client";

import { useId, useState } from "react";
import { useItemForm } from "@/app/_hooks/useItemForm";
import ItemFields from "./itemFields";

export default function NewItemForm({
	onAddItem,
	isQuickAdd = false,
	suggestCategory,
	rememberCategoryPreference,
}) {
	const detailsId = useId();
	const [isExpanded, setIsExpanded] = useState(false);
	const form = useItemForm({ suggestCategory, rememberCategoryPreference });

	const handleSubmit = async (event) => {
		event.preventDefault();
		await form.submit((item) => onAddItem(isQuickAdd ? item : { ...item, completed: false }));
	};

	return (
		<section className="w-full rounded-box border border-base-300 bg-base-100">
			<button
				type="button"
				aria-expanded={isExpanded}
				aria-controls={detailsId}
				className={`btn btn-primary w-full justify-between ${isExpanded ? "rounded-b-none" : ""}`}
				onClick={() => setIsExpanded((current) => !current)}
			>
				{isExpanded ? "Close Form" : isQuickAdd ? "Create a Quick Add" : "Add a new Item"}
				<span aria-hidden="true">{isExpanded ? "−" : "+"}</span>
			</button>
			<div id={detailsId} hidden={!isExpanded}>
				<form className="flex flex-col gap-4 p-4" onSubmit={handleSubmit}>
					<ItemFields
						draft={form.draft}
						onChange={form.updateDraft}
						automaticCategory={form.automaticCategory}
						suggestion={form.suggestion}
						disabled={form.isSubmitting}
					/>
					<button
						type="submit"
						disabled={form.isSubmitting || !form.canSubmit}
						className="btn btn-primary btn-lg h-auto w-full px-4 py-2"
					>
						{form.isSubmitting ? "Adding..." : isQuickAdd ? "Add Item to Quick Adds" : "Add Item to List"}
					</button>
				</form>
			</div>
		</section>
	);
}
