"use client";

import { useId, useState } from "react";
import { getItemFormValue } from "@/app/_utils/itemForm";
import CategoryBadge from "../atoms/categoryBadge";
import { CloseIcon, EditIcon, SettingsIcon, TrashIcon } from "../atoms/icons";
import ItemFields from "./itemFields";
import QuantityStepper from "./quantityStepper";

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
	targetListTitle,
	onIncrement,
	onDecrement,
	onUpdate,
	variant = "list",
	pendingOperation = null,
}) {
	const editableItem = { name, quantity, category, note };
	const item = { id, ...editableItem };
	const itemRef = { id, name };
	const actionsId = useId();

	const [actionMode, setActionMode] = useState("closed");
	const [isSaving, setIsSaving] = useState(false);
	const [draftItem, setDraftItem] = useState(editableItem);
	const [expectedUpdatedAt, setExpectedUpdatedAt] = useState(null);

	const isBusy = isSaving || Boolean(pendingOperation);
	const isAdding = pendingOperation === "send";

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

		if (isBusy || !onUpdate) return;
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
					disabled={isBusy}
					aria-busy={isBusy}
					aria-label={`${name}, quantity ${quantity}`}
					className={`card card-sm w-full cursor-pointer border border-base-300 bg-base-100 text-left shadow-sm transition active:bg-base-200 ${completed ? "opacity-60" : ""}`}
				>
					<span className="card-body gap-3 p-4">
						<span className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2">
							<span className="min-w-0">
								<span
									className={`block wrap-break-word text-3xl font-bold leading-tight ${completed ? "line-through" : ""}`}
								>
									{name}
								</span>
								<span className="badge badge-primary badge-lg mt-2 h-auto px-3 py-1">
									Need <span className="font-bold">{quantity}</span>
								</span>
							</span>
							<span className="flex min-w-0 max-w-28 justify-end">
								<CategoryBadge category={category} />
							</span>
							{note && (
								<span className="col-span-2 wrap-break-word text-sm font-medium text-base-content/70">
									{note}
								</span>
							)}
						</span>
					</span>
				</button>
			</li>
		);
	}

	return (
		<li>
			<article
				className={`card card-sm border border-base-300 bg-base-100 shadow-sm transition ${completed ? "opacity-60" : ""}`}
			>
				<div className="card-body gap-3 p-4">
					<div className="flex items-start justify-between gap-3">
						<div className="min-w-0 flex-1">
							<div className="flex items-start gap-3">
								{isList && (
									<input
										type="checkbox"
										className="checkbox checkbox-primary checkbox-xl shrink-0"
										checked={completed}
										disabled={isBusy}
										onChange={handleCheckboxChange}
										aria-label={`${name}, in cart`}
										title={
											completed
												? `Remove ${name} from the cart`
												: `Mark ${name} as in the cart`
										}
									/>
								)}

								<div className="min-w-0">
									<h2
										className={`wrap-break-word text-2xl font-bold leading-tight ${
											completed ? "line-through" : ""
										}`}
									>
										{name}
									</h2>

									<div className="mt-2 flex flex-wrap gap-2">
										<span className="badge badge-soft badge-neutral h-auto min-h-6 max-w-full px-2 py-0.5 text-left">
											Qty: <span className="font-bold">{quantity}</span>
										</span>

										<CategoryBadge category={item.category} />
									</div>

									{note && (
										<p className="mt-2 wrap-break-word text-sm text-base-content/70">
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
									aria-label={`Add ${name} to ${targetListTitle ?? "shopping list"}`}
									title={`Add ${name} to ${targetListTitle ?? "shopping list"}`}
									className="btn btn-soft btn-primary min-w-16 shrink-0"
									onClick={handleAdd}
									disabled={!onAdd || isBusy}
									aria-busy={isAdding}
								>
									{isAdding ? "Adding..." : "Add"}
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
								disabled={isBusy}
								className={`btn btn-square shrink-0 ${isActionsOpen ? "btn-neutral" : "btn-soft btn-neutral"}`}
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
						className="border-t border-base-300 bg-base-200/40 p-4"
					>
						{isEditMode ? (
							<ItemEditForm
								draftItem={draftItem}
								isSaving={isSaving}
								disabled={isBusy}
								onChange={updateDraft}
								onCancel={closeActions}
								onSubmit={handleSubmitEdit}
							/>
						) : (
							<div className="flex flex-wrap items-center gap-2">
								{onUpdate && (
									<button
										type="button"
										aria-label={`Edit ${name}`}
										title={`Edit ${name}`}
										className="btn btn-soft btn-neutral btn-square shrink-0"
										onClick={startEditMode}
										disabled={isBusy}
									>
										<EditIcon size="size-4" />
									</button>
								)}

								{(onIncrement || onDecrement) && (
									<div className="w-32 shrink-0">
										<QuantityStepper
											quantity={quantity}
											disabled={isBusy}
											label={`Quantity of ${name}`}
											onDecrease={onDecrement ? handleDecrement : undefined}
											onIncrease={onIncrement ? handleIncrement : undefined}
										/>
									</div>
								)}

								{onDelete && (
									<button
										type="button"
										aria-label={`Delete ${name}`}
										title={`Delete ${name}`}
										className="btn btn-error btn-outline btn-square ml-auto shrink-0"
										onClick={handleDelete}
										disabled={isBusy}
									>
										<TrashIcon size="size-4" />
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

function ItemEditForm({
	draftItem,
	isSaving,
	disabled,
	onChange,
	onCancel,
	onSubmit,
}) {
	return (
		<form className="flex flex-col gap-3" onSubmit={onSubmit}>
			<ItemFields
				draft={{ ...draftItem, categoryOverride: draftItem.category }}
				onChange={(field, value) =>
					onChange(field === "categoryOverride" ? "category" : field, value)
				}
				disabled={disabled}
				quantityStepper
			/>

			<div className="grid grid-cols-2 gap-2 border-t border-base-300 pt-3">
				<button
					type="button"
					className="btn btn-outline btn-neutral w-full"
					onClick={onCancel}
					disabled={disabled}
				>
					Cancel
				</button>

				<button
					type="submit"
					className="btn btn-primary w-full"
					disabled={
						disabled || !getItemFormValue(draftItem, draftItem.category)
					}
				>
					{isSaving ? "Saving..." : "Save"}
				</button>
			</div>
		</form>
	);
}
