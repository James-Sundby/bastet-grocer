"use client";

import { useState } from "react";

import { useItemForm } from "@/app/_hooks/useItemForm";
import ItemFields from "./itemFields";

export default function ItemEditorForm({
	item = null,
	disabled = false,
	copy,
	onAddItem,
	onUpdateItem,
	onDeleteItem,
	onCancelEdit,
	suggestCategory,
	rememberCategoryPreference,
}) {
	const isEditing = Boolean(item);
	const form = useItemForm({
		item,
		suggestCategory,
		rememberCategoryPreference,
	});
	const [isDeleting, setIsDeleting] = useState(false);
	const isSaving = form.isSubmitting;
	const isBusy = disabled || isSaving || isDeleting;

	const handleSubmit = async (event) => {
		event.preventDefault();
		if (isBusy) return;

		const succeeded = await form.submit((value, expectedUpdatedAt) =>
			isEditing
				? onUpdateItem(item.id, value, expectedUpdatedAt)
				: onAddItem(value),
		);

		if (isEditing && succeeded) onCancelEdit();
	};

	const handleDelete = async () => {
		if (!item || !onDeleteItem || isBusy) {
			return;
		}

		try {
			setIsDeleting(true);

			const succeeded = await onDeleteItem({
				id: item.id,
				name: item.name,
			});

			if (succeeded !== false) {
				onCancelEdit();
			}
		} finally {
			setIsDeleting(false);
		}
	};

	return (
		<>
			<form className="flex min-w-0 flex-col gap-3" onSubmit={handleSubmit}>
				<div className="flex flex-col gap-1">
					<h2 className="text-xl font-bold">
						{isEditing ? copy.editTitle : copy.addTitle}
					</h2>

					<p className="text-sm text-base-content/60">
						{isEditing ? copy.editDescription : copy.addDescription}
					</p>
				</div>

				<ItemFields
					draft={form.draft}
					onChange={form.updateDraft}
					automaticCategory={isEditing ? undefined : form.automaticCategory}
					suggestion={form.suggestion}
					disabled={isBusy}
					noteRows={3}
				/>

				{isEditing ? (
					<div className="grid grid-cols-2 gap-2 border-t border-base-300 pt-3">
						<button
							type="button"
							className="btn btn-outline btn-neutral h-auto min-h-10 min-w-0 px-3 py-2 whitespace-normal"
							onClick={onCancelEdit}
							disabled={isBusy}
						>
							Cancel
						</button>

						<button
							type="submit"
							className="btn btn-primary h-auto min-h-10 min-w-0 px-3 py-2 whitespace-normal"
							disabled={isBusy || !form.canSubmit}
						>
							{isSaving ? copy.editSavingLabel : copy.editSubmitLabel}
						</button>
					</div>
				) : (
					<button
						type="submit"
						className="btn btn-primary h-auto min-h-10 w-full px-3 py-2 whitespace-normal"
						disabled={isBusy || !form.canSubmit}
					>
						{isSaving ? copy.addSavingLabel : copy.addSubmitLabel}
					</button>
				)}
			</form>

			{isEditing && onDeleteItem && (
				<div className="flex flex-col gap-2 border-t border-base-300 pt-4">
					<p className="text-sm font-bold text-base-content">
						{copy.deleteTitle}
					</p>

					<button
						type="button"
						className="btn btn-error btn-outline h-auto min-h-10 w-full px-3 py-2 wrap-break-word whitespace-normal"
						onClick={handleDelete}
						disabled={isBusy}
					>
						{isDeleting ? copy.deletingLabel : `Delete ${item.name}`}
					</button>
				</div>
			)}
		</>
	);
}
