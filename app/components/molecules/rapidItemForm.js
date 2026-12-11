"use client";

import { useId, useState } from "react";
import { useItemForm } from "@/app/_hooks/useItemForm";
import { getCategory } from "@/app/constants/categories";
import { ITEM_LIMITS } from "@/app/constants/limits";
import { ItemCategoryField, ItemNoteField } from "./itemFields";
import QuantityStepper from "./quantityStepper";

export default function RapidItemForm({
	onAddItem,
	disabled = false,
	isQuickAdd = false,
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
	const submitLabel = isQuickAdd ? "Save" : "Add";
	const submitAriaLabel = isQuickAdd ? "Save Quick Add" : "Add item";
	const pendingAriaLabel = isQuickAdd ? "Saving Quick Add" : "Adding item";

	const handleSubmit = async (event) => {
		event.preventDefault();
		if (disabled) return;
		await submit((item) =>
			onAddItem(isQuickAdd ? item : { ...item, completed: false }),
		);
	};

	return (
		<form onSubmit={handleSubmit} className="flex flex-col gap-3">
			<div className="flex items-center gap-2">
				<input
					type="text"
					maxLength={ITEM_LIMITS.nameMaxLength}
					aria-label="Item name"
					placeholder={isQuickAdd ? "Save an item..." : "Add an item..."}
					value={draft.name}
					onChange={(event) => updateDraft("name", event.target.value)}
					inputMode="text"
					enterKeyHint="go"
					autoComplete="off"
					autoCapitalize="sentences"
					required
					className="input w-full min-w-0 flex-1 text-base"
				/>

				<button
					type="submit"
					aria-label={isSubmitting ? pendingAriaLabel : submitAriaLabel}
					disabled={disabled || isSubmitting || !canSubmit}
					className="btn btn-primary w-20 shrink-0"
				>
					{isSubmitting ? (
						<span
							aria-hidden="true"
							className="loading loading-spinner loading-sm"
						/>
					) : (
						submitLabel
					)}
				</button>
			</div>

			<div className="flex items-center justify-between gap-2">
				<span className="min-w-0 wrap-break-word text-sm text-base-content/70">
					Qty: {draft.quantity}
					{" · "}
					{draft.name.trim() || !isAutomatic ? categoryLabel : "Auto category"}
					{draft.note.trim() && " · Note"}
				</span>

				<button
					type="button"
					aria-label={isExpanded ? "Hide item details" : "Show item details"}
					title={isExpanded ? "Hide item details" : "Show item details"}
					aria-expanded={isExpanded}
					aria-controls={isExpanded ? detailsId : undefined}
					onClick={() => setIsExpanded((current) => !current)}
					className={`btn btn-sm min-h-10 min-w-28 shrink-0 ${isExpanded ? "btn-neutral" : "btn-soft btn-neutral"}`}
				>
					{isExpanded ? "Hide details" : "Details"}
				</button>
			</div>

			{isExpanded && (
				<fieldset
					id={detailsId}
					disabled={disabled || isSubmitting}
					className="flex min-w-0 flex-col gap-3 border-t border-base-300 pt-3"
				>
					<legend className="sr-only">Item details</legend>

					<div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] items-start gap-3">
						<div className="flex min-w-0 flex-col gap-1">
							<span className="text-sm font-semibold">Quantity</span>

							<QuantityStepper
								quantity={draft.quantity}
								onDecrease={() => changeQuantity(-1)}
								onIncrease={() => changeQuantity(1)}
								disabled={disabled || isSubmitting}
							/>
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
