"use client";

import { useId, useRef, useState } from "react";
import { LIST_LIMITS } from "@/app/constants/limits";
import { EditIcon, TrashIcon } from "../atoms/icons";
import Toast from "../atoms/toast";
import ModalHeader from "../molecules/modalHeader";

function ListNameForm({
	label,
	value,
	onChange,
	onSubmit,
	onCancel,
	placeholder,
	originalTitle = "",
	submitLabel,
	pendingLabel,
	isPending,
	isBusy,
}) {
	const inputId = useId();

	const trimmedValue = value.trim();

	const canSubmit =
		Boolean(trimmedValue) && trimmedValue !== originalTitle.trim();

	const isEditing = Boolean(onCancel);

	return (
		<form onSubmit={onSubmit} className="flex w-full min-w-0 flex-col gap-2">
			<label htmlFor={inputId} className="text-sm font-semibold">
				{label}
			</label>

			<div
				className={
					isEditing ? "flex flex-col gap-2" : "flex items-center gap-2"
				}
			>
				<input
					id={inputId}
					type="text"
					value={value}
					onChange={(event) => onChange(event.target.value)}
					className="input w-full min-w-0 text-base"
					placeholder={placeholder}
					maxLength={LIST_LIMITS.titleMaxLength}
					required
					disabled={isBusy}
				/>

				<div className={isEditing ? "grid grid-cols-2 gap-2" : "shrink-0"}>
					{isEditing && (
						<button
							type="button"
							className="btn btn-outline btn-neutral"
							onClick={onCancel}
							disabled={isBusy}
						>
							Cancel
						</button>
					)}

					<button
						type="submit"
						aria-label={isPending ? pendingLabel : submitLabel}
						className={`btn btn-primary ${isEditing ? "w-full" : "w-20"}`}
						disabled={isBusy || !canSubmit}
					>
						{isPending ? (
							<span
								aria-hidden="true"
								className="loading loading-spinner loading-sm"
							/>
						) : (
							submitLabel
						)}
					</button>
				</div>
			</div>
		</form>
	);
}

function GroceryListRow({
	list,
	isActive,
	isBusy,
	canDelete,
	onSelect,
	onRename,
	onDelete,
}) {
	return (
		<div className="flex items-center gap-2">
			<button
				type="button"
				aria-current={isActive ? "true" : undefined}
				aria-label={
					isActive
						? `${list.title}, active shopping list`
						: `Switch to ${list.title}`
				}
				onClick={onSelect}
				disabled={isBusy || isActive}
				className="flex min-h-10 min-w-0 flex-1 flex-col items-start justify-center gap-1 rounded-field px-2 py-1 text-left text-base-content enabled:hover:bg-base-200"
			>
				<span className="w-full wrap-break-word font-semibold">
					{list.title}
				</span>

				{isActive && (
					<span className="badge badge-soft badge-primary badge-sm text-primary-content">
						Active list
					</span>
				)}
			</button>

			{onRename && (
				<button
					type="button"
					aria-label={`Rename ${list.title}`}
					title={`Rename ${list.title}`}
					onClick={onRename}
					disabled={isBusy}
					className="btn btn-square btn-soft btn-neutral shrink-0"
				>
					<EditIcon size="size-4" />
				</button>
			)}

			{canDelete && onDelete && (
				<button
					type="button"
					aria-label={`Delete ${list.title}`}
					title={`Delete ${list.title}`}
					onClick={onDelete}
					disabled={isBusy}
					className="btn btn-square btn-outline btn-error shrink-0"
				>
					<TrashIcon size="size-4" />
				</button>
			)}
		</div>
	);
}

function DeleteListConfirmation({
	list,
	onCancel,
	onConfirm,
	isDeleting,
	isBusy,
}) {
	return (
		<section className="flex flex-col gap-3 p-1">
			<h3 className="wrap-break-word font-semibold text-base-content">
				Delete {list.title}?
			</h3>

			<p className="text-sm text-base-content">
				This will permanently delete this shopping list and all its grocery
				items. This action cannot be undone.
			</p>

			<div className="grid grid-cols-2 gap-2">
				<button
					type="button"
					className="btn btn-outline btn-neutral"
					onClick={onCancel}
					disabled={isBusy}
				>
					Cancel
				</button>

				<button
					type="button"
					className="btn btn-error"
					onClick={onConfirm}
					disabled={isBusy}
				>
					{isDeleting ? "Deleting..." : "Delete List"}
				</button>
			</div>
		</section>
	);
}

export default function ShoppingListManager({
	lists,
	activeListId,
	onSelectList,
	onCreateList,
	onRenameList,
	onDeleteList,
	canManageLists = false,
	toasts,
}) {
	const modalRef = useRef(null);
	const titleId = useId();

	const [newListTitle, setNewListTitle] = useState("");
	const [renameTitle, setRenameTitle] = useState("");
	const [listAction, setListAction] = useState(null);
	const [pendingAction, setPendingAction] = useState(null);

	const isCreating = pendingAction === "create";
	const isRenaming = pendingAction === "rename";
	const isDeleting = pendingAction === "delete";
	const isBusy = pendingAction !== null;

	const hasMultipleLists = lists.length > 1;
	const canDeleteLists = canManageLists && hasMultipleLists;
	const deleteTarget =
		canDeleteLists && listAction?.type === "delete"
			? lists.find((list) => list.id === listAction.listId)
			: null;

	const resetListAction = () => {
		setListAction(null);
		setRenameTitle("");
	};

	const openModal = () => {
		const modal = modalRef.current;

		if (!modal || modal.open) return;

		setNewListTitle("");
		resetListAction();

		modal.showModal();
	};

	const closeModal = () => {
		modalRef.current?.close();
	};

	const handleSelectList = (listId) => {
		if (isBusy || !listId || listId === activeListId) return;

		onSelectList(listId);
		closeModal();
	};

	const startRename = (list) => {
		if (isBusy || !canManageLists) return;

		setRenameTitle(list.title);

		setListAction({
			type: "rename",
			listId: list.id,
		});
	};

	const startDelete = (listId) => {
		if (isBusy || !canDeleteLists) return;

		setRenameTitle("");

		setListAction({
			type: "delete",
			listId,
		});
	};

	const handleCreate = async (event) => {
		event.preventDefault();

		const trimmedTitle = newListTitle.trim();

		if (!canManageLists || !trimmedTitle || isBusy) return;

		setPendingAction("create");

		try {
			const newList = await onCreateList(trimmedTitle);

			if (newList) {
				setNewListTitle("");
				resetListAction();
				closeModal();
			}
		} finally {
			setPendingAction(null);
		}
	};

	const handleRename = async (event, list) => {
		event.preventDefault();

		const trimmedTitle = renameTitle.trim();

		if (
			!canManageLists ||
			isBusy ||
			!trimmedTitle ||
			trimmedTitle === list.title.trim()
		) {
			return;
		}

		setPendingAction("rename");

		try {
			const renamedList = await onRenameList(list.id, trimmedTitle);

			if (renamedList) {
				resetListAction();
			}
		} finally {
			setPendingAction(null);
		}
	};

	const handleDelete = async (listId) => {
		if (
			isBusy ||
			!canDeleteLists ||
			listAction?.type !== "delete" ||
			listAction.listId !== listId ||
			!lists.some((list) => list.id === listId)
		) {
			return;
		}

		const isDeletingActiveList = listId === activeListId;

		setPendingAction("delete");

		try {
			const deletedListId = await onDeleteList(listId);

			if (deletedListId) {
				resetListAction();

				if (isDeletingActiveList) {
					closeModal();
				}
			}
		} finally {
			setPendingAction(null);
		}
	};

	return (
		<>
			<button
				type="button"
				className="btn btn-soft btn-neutral h-auto min-h-12 min-w-0 px-3 py-2 whitespace-normal lg:min-h-10"
				onClick={openModal}
			>
				{canManageLists ? "Manage Lists" : "Switch List"}
			</button>

			<dialog
				ref={modalRef}
				className="modal modal-top sm:modal-middle"
				aria-labelledby={titleId}
				data-inline-toasts={toasts ? "" : undefined}
				onClose={resetListAction}
				onCancel={(event) => {
					if (isBusy) {
						event.preventDefault();
					}
				}}
			>
				<div
					className={`modal-box flex w-full max-w-none flex-col border bg-base-100 p-0 text-left sm:max-w-md ${deleteTarget ? "border-error" : "border-primary"}`}
				>
					<ModalHeader
						titleId={titleId}
						variant={deleteTarget ? "error" : "primary"}
						title={
							canManageLists ? "Manage Shopping Lists" : "Select Shopping List"
						}
					>
						<form method="dialog" className="shrink-0">
							<button
								type="submit"
								className="btn btn-neutral shrink-0 px-4"
								disabled={isBusy}
							>
								Done
							</button>
						</form>
					</ModalHeader>

					<div className="flex flex-col gap-4 p-4">
						<section className="flex flex-col gap-3">
							<h3 className="text-sm font-semibold">Your Shopping Lists</h3>

							<ul className="flex flex-col gap-2">
								{lists.map((list) => {
									const isActive = list.id === activeListId;

									const isEditingThisList =
										canManageLists &&
										listAction?.type === "rename" &&
										listAction.listId === list.id;

									const isDeletingThisList = list === deleteTarget;
									const rowColours = isDeletingThisList
										? "border-error bg-error/10"
										: isActive
											? "border-primary/40 bg-primary/5"
											: "border-base-300 bg-base-100";

									return (
										<li
											key={list.id}
											className={`min-w-0 rounded-box border p-2 ${rowColours}`}
										>
											{isEditingThisList ? (
												<ListNameForm
													label={`Rename ${list.title}`}
													value={renameTitle}
													originalTitle={list.title}
													onChange={setRenameTitle}
													onSubmit={(event) => handleRename(event, list)}
													onCancel={resetListAction}
													submitLabel="Save"
													pendingLabel="Renaming list"
													isPending={isRenaming}
													isBusy={isBusy}
												/>
											) : isDeletingThisList ? (
												<DeleteListConfirmation
													list={list}
													onCancel={resetListAction}
													onConfirm={() => handleDelete(list.id)}
													isDeleting={isDeleting}
													isBusy={isBusy}
												/>
											) : (
												<GroceryListRow
													list={list}
													isActive={isActive}
													isBusy={isBusy}
													canDelete={canDeleteLists}
													onSelect={() => handleSelectList(list.id)}
													onRename={
														canManageLists ? () => startRename(list) : undefined
													}
													onDelete={
														canDeleteLists
															? () => startDelete(list.id)
															: undefined
													}
												/>
											)}
										</li>
									);
								})}
							</ul>
						</section>

						{canManageLists && (
							<div className="border-t border-base-300 pt-4">
								<ListNameForm
									label="Create a New List"
									value={newListTitle}
									onChange={setNewListTitle}
									onSubmit={handleCreate}
									placeholder="Costco run"
									submitLabel="Create"
									pendingLabel="Creating list"
									isPending={isCreating}
									isBusy={isBusy}
								/>
							</div>
						)}

						<Toast toasts={toasts} inline />
					</div>
				</div>

				<form method="dialog" className="modal-backdrop">
					<button
						type="submit"
						aria-label="Close list manager"
						disabled={isBusy}
					>
						Close
					</button>
				</form>
			</dialog>
		</>
	);
}
