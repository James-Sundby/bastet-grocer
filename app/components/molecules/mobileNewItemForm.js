"use client";

import { useId, useState } from "react";
import {
	CloseIcon,
	EditIcon,
	MinusIcon,
	PlusIcon,
} from "@/app/components/atoms/icons";
import { CATEGORIES } from "@/app/constants/categories";

const initialDraft = {
	name: "",
	quantity: 1,
	categoryOverride: null,
	note: "",
};

export default function MobileNewItemForm({
	onAddItem,
	suggestCategory,
	rememberCategoryPreference,
}) {
	const detailsId = useId();

	const [draft, setDraft] = useState(initialDraft);
	const [isExpanded, setIsExpanded] = useState(false);
	const [isSubmitting, setIsSubmitting] = useState(false);

	const defaultCategory = CATEGORIES[0]?.value ?? "";

	const suggestion = draft.name.trim() ? suggestCategory?.(draft.name) : null;

	const automaticCategory = suggestion?.category ?? defaultCategory;

	const category = draft.categoryOverride ?? automaticCategory;

	const categoryLabel =
		CATEGORIES.find((item) => item.value === category)?.label ?? category;

	const automaticCategoryLabel =
		CATEGORIES.find((item) => item.value === automaticCategory)?.label ??
		automaticCategory;

	const isAutomatic = draft.categoryOverride === null;

	const updateDraft = (field, value) => {
		setDraft((current) => ({
			...current,
			[field]: value,
		}));
	};

	const resetForm = (submittedDraft) => {
		setDraft((current) =>
			current === submittedDraft ? { ...initialDraft } : current,
		);
	};

	const handleChangeQuantity = (amount) => {
		setDraft((current) => ({
			...current,
			quantity: Math.min(99, Math.max(1, current.quantity + amount)),
		}));
	};

	const handleSubmit = async (event) => {
		event.preventDefault();

		const trimmedName = draft.name.trim();

		if (!trimmedName || isSubmitting) return;

		const safeQuantity = Number(draft.quantity);

		if (
			!Number.isInteger(safeQuantity) ||
			safeQuantity < 1 ||
			safeQuantity > 99
		) {
			return;
		}

		const submittedDraft = draft;

		const newItem = {
			name: trimmedName,
			quantity: safeQuantity,
			category,
			note: draft.note.trim(),
			completed: false,
		};

		try {
			setIsSubmitting(true);

			const wasAdded = await onAddItem(newItem);

			if (!wasAdded) return;

			resetForm(submittedDraft);

			void Promise.resolve()
				.then(() =>
					rememberCategoryPreference?.({
						name: trimmedName,
						category,
						wasManuallySelected: !isAutomatic,
					}),
				)
				.catch((error) => {
					console.error("Unable to remember category preference", error);
				});
		} catch (error) {
			console.error("Unable to add item", error);
		} finally {
			setIsSubmitting(false);
		}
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
					disabled={isSubmitting || !draft.name.trim()}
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
									onClick={() => handleChangeQuantity(-1)}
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
									onClick={() => handleChangeQuantity(1)}
									className="btn btn-square btn-soft btn-primary"
								>
									<PlusIcon />
								</button>
							</div>
						</div>

						<label className="flex min-w-0 flex-col gap-1">
							<span className="text-sm font-semibold">Category</span>

							<select
								value={draft.categoryOverride ?? ""}
								onChange={(event) =>
									updateDraft("categoryOverride", event.target.value || null)
								}
								className="select w-full min-w-0 text-base"
							>
								<option value="">Auto — {automaticCategoryLabel}</option>

								{CATEGORIES.map((item) => (
									<option key={item.value} value={item.value}>
										{item.label}
									</option>
								))}
							</select>

							{isAutomatic &&
								suggestion &&
								suggestion.source !== "fallback" && (
									<span className="text-xs font-medium text-primary">
										{suggestion.source === "preference"
											? "Remembered for this household"
											: "Suggested from the item name"}
									</span>
								)}
						</label>
					</div>

					<label className="flex flex-col gap-1">
						<span className="flex items-center gap-2">
							<span className="text-sm font-semibold">Note</span>

							<span className="badge badge-sm badge-secondary">Optional</span>
						</span>

						<textarea
							value={draft.note}
							onChange={(event) => updateDraft("note", event.target.value)}
							maxLength={120}
							rows={2}
							placeholder="Brand, flavour, backup choice..."
							className="textarea w-full text-base"
						/>
					</label>
				</fieldset>
			)}
		</form>
	);
}
