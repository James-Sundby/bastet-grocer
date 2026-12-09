"use client";

import { useState } from "react";

import { useItemForm } from "@/app/_hooks/useItemForm";
import ItemFields from "../molecules/itemFields";
import { CancelIcon, PlusIcon, SaveIcon, TrashIcon } from "../atoms/icons";

export default function ItemEditor({
	item = null,
	copy,
	onAddItem,
	onUpdateItem,
	onDeleteItem,
	onCancelEdit,
	suggestCategory,
	rememberCategoryPreference,
}) {
	const isEditing = Boolean(item);
	const form = useItemForm({ item, suggestCategory, rememberCategoryPreference });
	const [isDeleting, setIsDeleting] = useState(false);
	const isSaving = form.isSubmitting;
	const isBusy = isSaving || isDeleting;

	const handleSubmit = async (event) => {
		event.preventDefault();
		if (isBusy) return;

		const succeeded = await form.submit((value, expectedUpdatedAt) =>
			isEditing ? onUpdateItem(item.id, value, expectedUpdatedAt) : onAddItem(value),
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
			<form className="flex flex-col gap-4" onSubmit={handleSubmit}>
				<div>
					<h2 className="text-xl font-bold">
						{isEditing ? copy.editTitle : copy.addTitle}
					</h2>

					<p className="mt-1 text-sm text-base-content/60">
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
					<div className="grid grid-cols-2 gap-2">
						<button
							type="button"
							className="btn btn-outline h-auto px-4 py-2"
							onClick={onCancelEdit}
							disabled={isBusy}
						>
							Cancel
							<CancelIcon size="size-4" />
						</button>

						<button
							type="submit"
							className="btn btn-primary h-auto px-4 py-2"
							disabled={isBusy || !form.canSubmit}
						>
							{isSaving ? copy.editSavingLabel : copy.editSubmitLabel}
							<SaveIcon size="size-4" className="-translate-y-px" />
						</button>
					</div>
				) : (
					<button
						type="submit"
						className="btn btn-primary h-auto w-full px-4 py-2"
						disabled={isBusy || !form.canSubmit}
					>
						{isSaving ? copy.addSavingLabel : copy.addSubmitLabel}
						<PlusIcon size="size-4" className="-translate-y-px" />
					</button>
				)}
			</form>

			{isEditing && onDeleteItem && (
				<div className="border-t border-base-300 pt-5">
					<p className="mb-2 text-sm font-bold text-error">
						{copy.deleteTitle}
					</p>

					<button
						type="button"
						className="btn btn-error btn-outline h-auto w-full px-4 py-2"
						onClick={handleDelete}
						disabled={isBusy}
					>
						{isDeleting ? copy.deletingLabel : `Delete ${item.name}`}
						<TrashIcon size="size-4" className="-translate-y-px" />
					</button>
				</div>
			)}
		</>
	);
}
