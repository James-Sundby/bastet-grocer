"use client";

import { useId, useState } from "react";
import {
	CloseIcon,
	EditIcon,
	MinusIcon,
	PlusIcon,
} from "@/app/components/atoms/icons";
import { useItemForm } from "@/app/_hooks/useItemForm";
import { getCategory } from "@/app/constants/categories";
import { ItemCategoryField, ItemNoteField } from "./itemFields";

export default function MobileNewItemForm({
	onAddItem,
	suggestCategory,
	rememberCategoryPreference,
}) {
	const detailsId = useId();

	const [isExpanded, setIsExpanded] = useState(false);
	const {
		draft,
		category,
		automaticCategory,
		suggestion,
		isAutomatic,
		updateDraft,
		changeQuantity,
		canSubmit,
		isSubmitting,
		submit,
	} = useItemForm({ suggestCategory, rememberCategoryPreference });

	const categoryLabel = getCategory(category).label;

	const handleSubmit = async (event) => {
		event.preventDefault();
		await submit((item) => onAddItem({ ...item, completed: false }));
	};

	return (
		<form onSubmit={handleSubmit} className="flex flex-col gap-2">
			<div className="flex items-center gap-2">
				<input
					type="text"
					maxLength={50}
					aria-label="Item name"
					placeholder="Add an item..."
					value={draft.name}
					onChange={(event) => updateDraft("name", event.target.value)}
					inputMode="text"
					enterKeyHint="go"
					autoComplete="off"
					autoCapitalize="sentences"
					required
					className="input min-w-0 flex-1 text-base"
				/>

				<button
					type="submit"
					aria-label={isSubmitting ? "Adding item" : "Add item"}
					disabled={isSubmitting || !canSubmit}
					className="btn btn-primary w-20 shrink-0"
				>
					{isSubmitting ? (
						<span
							aria-hidden="true"
							className="loading loading-spinner loading-sm"
						/>
					) : (
						"Add"
					)}
				</button>
			</div>

			<div className="flex items-center justify-between gap-2">
				<span className="text-sm text-base-content/70">
					Qty: {draft.quantity}
					{" · "}
					{draft.name.trim() || !isAutomatic ? categoryLabel : "Auto category"}
					{draft.note.trim() && " · Note"}
				</span>

				<button
					type="button"
					aria-label={isExpanded ? "Hide item details" : "Edit item details"}
					title={isExpanded ? "Hide item details" : "Edit item details"}
					aria-expanded={isExpanded}
					aria-controls={isExpanded ? detailsId : undefined}
					onClick={() => setIsExpanded((current) => !current)}
					className="btn btn-outline btn-square shrink-0"
				>
					{isExpanded ? (
						<CloseIcon size="size-4" />
					) : (
						<EditIcon size="size-4" />
					)}
				</button>
			</div>

			{isExpanded && (
				<fieldset
					id={detailsId}
					disabled={isSubmitting}
					className="flex min-w-0 flex-col gap-3 border-t border-base-300 pt-3"
				>
					<legend className="sr-only">Item details</legend>

					<div className="grid grid-cols-[8rem_minmax(0,1fr)] items-start gap-3">
						<div className="flex min-w-0 flex-col gap-1">
							<span className="text-sm font-semibold">Quantity</span>

							<div className="flex w-full gap-1">
								<button
									type="button"
									aria-label="Decrease quantity"
									disabled={draft.quantity <= 1}
									onClick={() => changeQuantity(-1)}
									className="btn btn-square btn-soft btn-accent"
								>
									<MinusIcon />
								</button>

								<div
									aria-live="polite"
									className="flex min-w-0 flex-1 items-center justify-center rounded-field border border-base-300 font-semibold"
								>
									{draft.quantity}
								</div>

								<button
									type="button"
									aria-label="Increase quantity"
									disabled={draft.quantity >= 99}
									onClick={() => changeQuantity(1)}
									className="btn btn-square btn-soft btn-primary"
								>
									<PlusIcon />
								</button>
							</div>
						</div>

						<ItemCategoryField
							value={draft.categoryOverride}
							onChange={(value) => updateDraft("categoryOverride", value)}
							automaticCategory={automaticCategory}
							suggestion={suggestion}
						/>
					</div>

					<ItemNoteField
						value={draft.note}
						onChange={(value) => updateDraft("note", value)}
					/>
				</fieldset>
			)}
		</form>
	);
}
