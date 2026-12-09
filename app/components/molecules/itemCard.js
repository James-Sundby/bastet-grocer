"use client";

import { useId, useState } from "react";
import { getItemFormValue } from "@/app/_utils/itemForm";
import CategoryBadge from "../atoms/categoryBadge";
import {
	AddtoCartIcon,
	CancelIcon,
	CloseIcon,
	EditIcon,
	SaveIcon,
	SettingsIcon,
	TrashIcon,
} from "../atoms/icons";
import ItemFields from "./itemFields";

export default function ItemCard({
	id,
	name,
	quantity,
	category,
	note = "",
	completed = false,
	updatedAt = null,
	onDelete,
	onStatusChange,
	onAdd,
	onIncrement,
	onDecrement,
	onUpdate,
	variant = "list",
}) {
	const editableItem = { name, quantity, category, note };
	const item = { id, ...editableItem };
	const itemRef = { id, name };
	const actionsId = useId();

	const [actionMode, setActionMode] = useState("closed");
	const [isSaving, setIsSaving] = useState(false);
	const [draftItem, setDraftItem] = useState(editableItem);
	const [expectedUpdatedAt, setExpectedUpdatedAt] = useState(null);

	const isList = variant === "list";
	const isQuickAdd = variant === "quick-add";
	const isShopping = variant === "shopping";

	const isActionsOpen = actionMode !== "closed";
	const isEditMode = actionMode === "edit";

	const resetDraft = () => {
		setDraftItem(editableItem);
	};

	const updateDraft = (field, value) => {
		setDraftItem((current) => ({
			...current,
			[field]: value,
		}));
	};

	const startEditMode = () => {
		resetDraft();
		setExpectedUpdatedAt(updatedAt);
		setActionMode("edit");
	};

	const closeActions = () => {
		resetDraft();
		setActionMode("closed");
	};

	const handleCheckboxChange = (event) => {
		onStatusChange?.(id, event.target.checked);
	};

	const handleCardClick = () => {
		onStatusChange?.(id, !completed);
	};


	const handleToggleActions = (event) => {
		event.stopPropagation();

		if (isActionsOpen) {
			closeActions();
			return;
		}

		setActionMode("actions");
	};

	const handleAdd = (event) => {
		event.stopPropagation();
		onAdd?.(item);
	};

	const handleIncrement = (event) => {
		event.stopPropagation();
		onIncrement?.(itemRef, 1);
	};

	const handleDecrement = (event) => {
		event.stopPropagation();
		onDecrement?.(itemRef, -1);
	};

	const handleDelete = (event) => {
		event.stopPropagation();
		onDelete?.(itemRef);
	};

	const handleSubmitEdit = async (event) => {
		event.preventDefault();
		event.stopPropagation();

		if (isSaving || !onUpdate) return;
		const value = getItemFormValue(draftItem, draftItem.category);
		if (!value) return;

		try {
			setIsSaving(true);

			const wasUpdated = await onUpdate(id, value, expectedUpdatedAt);

			if (wasUpdated) {
				setActionMode("closed");
			}
		} finally {
			setIsSaving(false);
		}
	};

	if (isShopping) {
		return (
			<li>
				<button
					type="button"
					onClick={handleCardClick}
					aria-pressed={completed}
					aria-label={`${name}, quantity ${quantity}`}
					className={`card card-sm w-full cursor-pointer border border-base-300 bg-base-100 text-left shadow-sm transition active:bg-base-200 ${completed ? "opacity-60" : ""}`}
				>
					<span className="card-body">
						<span className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2">
							<span className="min-w-0">
								<span className={`block wrap-break-word text-3xl font-bold ${completed ? "line-through" : ""}`}>
									{name}
								</span>
								<span className="badge badge-primary badge-lg mt-2 h-auto px-3 py-1">
									Need <span className="font-bold">{quantity}</span>
								</span>
							</span>
							<CategoryBadge category={category} />
							{note && <span className="col-span-2 text-sm font-medium text-base-content/70">{note}</span>}
						</span>
					</span>
				</button>
			</li>
		);
	}

	return (
		<li>
			<article className={`card card-sm border border-base-300 bg-base-100 shadow-sm transition ${completed ? "opacity-60" : ""}`}>
				<div className="card-body">
					<div className="flex items-start justify-between gap-3">
						<div className="min-w-0 flex-1">
							<div className="flex items-start gap-3">
								{isList && (
									<input
										type="checkbox"
										className="checkbox checkbox-primary checkbox-xl shrink-0"
										checked={completed}
										onChange={handleCheckboxChange}
										aria-label={`${name}, in cart`}
										title={completed ? `Remove ${name} from the cart` : `Mark ${name} as in the cart`}
									/>
								)}

								<div className="min-w-0">
									<h2
										className={`wrap-break-word text-2xl font-bold ${
											completed ? "line-through" : ""
										}`}
									>
										{name}
									</h2>

									<div className="mt-2 flex flex-wrap gap-2">
										<span className="badge badge-neutral badge-outline">
											Qty: <span className="font-bold">{quantity}</span>
										</span>

										<CategoryBadge category={item.category} />
									</div>

									{note && (
										<p className="mt-2 text-sm text-base-content/70">
											{note}
										</p>
									)}
								</div>
							</div>
						</div>

						<div className="flex shrink-0 items-center gap-2">
							{isQuickAdd && (
								<button
									type="button"
									aria-label={`Add ${name} to shopping list`}
									title={`Add ${name} to shopping list`}
									className="btn btn-primary btn-sm h-auto px-4 py-2"
									onClick={handleAdd}
								>
									<AddtoCartIcon size="size-4" />
									Add to Cart
								</button>
							)}

							<button
								type="button"
								aria-expanded={isActionsOpen}
								aria-controls={isActionsOpen ? actionsId : undefined}
								aria-label={
									isActionsOpen
										? `Close ${name} options`
										: `Open ${name} options`
								}
								title={
									isActionsOpen
										? `Close ${name} options`
										: `Open ${name} options`
								}
								onClick={handleToggleActions}
								disabled={isSaving}
								className="btn btn-ghost btn-sm h-auto px-2 py-2"
							>
								{isActionsOpen ? (
									<CloseIcon size="size-4" />
								) : (
									<SettingsIcon size="size-4" />
								)}
							</button>
						</div>
					</div>
				</div>

				{isActionsOpen && (
					<div
						id={actionsId}
						className="border-t border-base-300 bg-base-200/40 px-4 pt-3 pb-4"
					>
						{isEditMode ? (
							<ItemEditForm
								draftItem={draftItem}
								isSaving={isSaving}
								onChange={updateDraft}
								onCancel={closeActions}
								onSubmit={handleSubmitEdit}
							/>
						) : (
							<div className="flex flex-wrap items-center gap-2">
								{onUpdate && (
									<button
										type="button"
										className="btn btn-outline btn-sm h-auto px-4 py-2"
										onClick={startEditMode}
									>
										<EditIcon size="size-4" />
										Edit
									</button>
								)}

								{onIncrement && (
									<button
										type="button"
										aria-label={`Increase quantity of ${name}`}
										className="btn btn-primary btn-sm h-auto px-4 py-2"
										onClick={handleIncrement}
										disabled={quantity >= 99}
									>
										+ 1
									</button>
								)}

								{onDecrement && quantity > 1 && (
									<button
										type="button"
										aria-label={`Decrease quantity of ${name}`}
										className="btn btn-accent btn-sm h-auto px-4 py-2"
										onClick={handleDecrement}
									>
										- 1
									</button>
								)}

								{onDelete && (
									<button
										type="button"
										aria-label={`Delete ${name}`}
										className="btn btn-error btn-sm ml-auto h-auto px-4 py-2"
										onClick={handleDelete}
									>
										<TrashIcon size="size-4" />
										Delete
									</button>
								)}
							</div>
						)}
					</div>
				)}
			</article>
		</li>
	);
}

function ItemEditForm({ draftItem, isSaving, onChange, onCancel, onSubmit }) {
	return (
		<form className="flex flex-col gap-4" onSubmit={onSubmit}>
			<ItemFields
				draft={{ ...draftItem, categoryOverride: draftItem.category }}
				onChange={(field, value) =>
					onChange(field === "categoryOverride" ? "category" : field, value)
				}
				disabled={isSaving}
			/>

			<div className="grid grid-cols-2 gap-2">
				<button
					type="button"
					className="btn btn-outline btn-sm h-auto px-4 py-2"
					onClick={onCancel}
					disabled={isSaving}
				>
					Cancel
					<CancelIcon size="size-4" />
				</button>

				<button
					type="submit"
					className="btn btn-primary btn-sm h-auto px-4 py-2"
					disabled={isSaving || !getItemFormValue(draftItem, draftItem.category)}
				>
					{isSaving ? "Saving..." : "Save"}
					<SaveIcon size="size-4" />
				</button>
			</div>
		</form>
	);
}
