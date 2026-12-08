"use client";

import { useId, useRef, useState } from "react";
import {
	CancelIcon,
	CloseIcon,
	ListIcon,
	PlusIcon,
	SaveIcon,
	TrashIcon,
} from "../atoms/icons";
import Toast from "../atoms/toast";

export default function ListManager({
	lists,
	activeList,
	activeListId,
	onSelectList,
	onCreateList,
	onRenameList,
	onDeleteList,
	toasts,
}) {
	const modalRef = useRef(null);
	const titleId = useId();
	const createInputId = useId();
	const renameInputId = useId();

	const [newListTitle, setNewListTitle] = useState("");
	const [renameTitle, setRenameTitle] = useState("");
	const [isCreating, setIsCreating] = useState(false);
	const [isRenaming, setIsRenaming] = useState(false);
	const [isDeleting, setIsDeleting] = useState(false);
	const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

	const activeTitle = activeList?.title ?? "";
	const trimmedNewListTitle = newListTitle.trim();
	const trimmedRenameTitle = renameTitle.trim();
	const isBusy = isCreating || isRenaming || isDeleting;

	const openModal = () => {
		const modal = modalRef.current;

		if (!modal || modal.open) return;

		setNewListTitle("");
		setRenameTitle(activeTitle);
		setIsConfirmingDelete(false);

		modal.showModal();
	};

	const handleCreate = async (event) => {
		event.preventDefault();

		if (!trimmedNewListTitle || isBusy) return;

		setIsCreating(true);

		try {
			const newList = await onCreateList(trimmedNewListTitle);

			if (newList) {
				setNewListTitle("");
				setRenameTitle(newList.title);
				setIsConfirmingDelete(false);
				modalRef.current?.close();
			}
		} finally {
			setIsCreating(false);
		}
	};

	const handleRename = async (event) => {
		event.preventDefault();

		if (
			isBusy ||
			!activeListId ||
			!trimmedRenameTitle ||
			trimmedRenameTitle === activeTitle.trim()
		) {
			return;
		}

		setIsRenaming(true);

		try {
			const renamedList = await onRenameList(activeListId, trimmedRenameTitle);

			if (renamedList) {
				setRenameTitle(renamedList.title);
				setIsConfirmingDelete(false);
			}
		} finally {
			setIsRenaming(false);
		}
	};

	const handleSelectList = (event) => {
		const nextListId = event.target.value;

		if (isBusy || !nextListId || nextListId === activeListId) {
			return;
		}

		onSelectList(nextListId);
		modalRef.current?.close();
	};

	const handleDelete = async () => {
		if (isBusy || !activeListId || lists.length <= 1) return;

		if (!isConfirmingDelete) {
			setIsConfirmingDelete(true);
			return;
		}

		setIsDeleting(true);

		try {
			const deletedListId = await onDeleteList(activeListId);

			if (deletedListId) {
				modalRef.current?.close();
			}
		} finally {
			setIsDeleting(false);
		}
	};

	return (
		<>
			<button
				type="button"
				className="btn btn-lg lg:btn-md btn-outline h-auto px-4 py-2"
				onClick={openModal}
			>
				Manage my Lists
				<ListIcon size="size-4" />
			</button>

			<dialog
				ref={modalRef}
				className="modal"
				aria-labelledby={titleId}
				data-inline-toasts={toasts ? "" : undefined}
				onClose={() => setIsConfirmingDelete(false)}
				onCancel={(event) => {
					if (isBusy) {
						event.preventDefault();
					}
				}}
			>
				<div className="modal-box max-h-[85dvh] w-[92vw] max-w-md overflow-y-auto text-left">
					<div>
						<h3 id={titleId} className="text-xl font-bold">
							Manage Shopping Lists
						</h3>

						<p className="mt-1 text-sm text-base-content/70">
							Switch lists, create a new list, or edit the current one.
						</p>
					</div>

					<div className="mt-5 flex flex-col gap-4">
						{lists.length > 1 && (
							<label className="flex w-full min-w-0 flex-col gap-1">
								<span className="text-sm font-semibold">
									Change Active List
								</span>

								<select
									className="select w-full min-w-0 text-base"
									value={activeListId ?? ""}
									onChange={handleSelectList}
									disabled={isBusy}
								>
									{lists.map((list) => (
										<option key={list.id} value={list.id}>
											{list.title}
										</option>
									))}
								</select>
							</label>
						)}

						<form
							className="flex w-full flex-col gap-1"
							onSubmit={handleCreate}
						>
							<label htmlFor={createInputId} className="text-sm font-semibold">
								Create a New List
							</label>

							<div className="flex gap-2">
								<input
									id={createInputId}
									type="text"
									value={newListTitle}
									onChange={(event) => setNewListTitle(event.target.value)}
									className="input min-w-0 flex-1 text-base"
									placeholder="Costco run"
									maxLength={50}
									disabled={isBusy}
								/>

								<button
									type="submit"
									className="btn btn-primary h-auto shrink-0 px-4 py-2"
									disabled={isBusy || !trimmedNewListTitle}
								>
									{isCreating ? "Creating..." : "Create"}
									<PlusIcon size="size-4" />
								</button>
							</div>
						</form>

						<form
							className="flex w-full flex-col gap-1"
							onSubmit={handleRename}
						>
							<label htmlFor={renameInputId} className="text-sm font-semibold">
								Rename Current List
							</label>

							<div className="flex gap-2">
								<input
									id={renameInputId}
									type="text"
									value={renameTitle}
									onChange={(event) => {
										setRenameTitle(event.target.value);
										setIsConfirmingDelete(false);
									}}
									className="input min-w-0 flex-1 text-base"
									maxLength={50}
									disabled={isBusy || !activeListId}
								/>

								<button
									type="submit"
									className="btn btn-outline h-auto shrink-0 px-4 py-2"
									disabled={
										isBusy ||
										!activeListId ||
										!trimmedRenameTitle ||
										trimmedRenameTitle === activeTitle.trim()
									}
								>
									{isRenaming ? "Saving..." : "Save"}
									<SaveIcon size="size-4" />
								</button>
							</div>
						</form>

						<div className="card card-sm bg-error/10">
							<div className="card-body">
								<p className="card-title text-error">Delete Current List</p>

								{isConfirmingDelete && (
									<p className="text-sm font-medium text-error">
										Click confirm to permanently delete{" "}
										<span className="font-bold">
											{activeTitle || "this list"}
										</span>
										.
									</p>
								)}

								<div className="mt-4 grid grid-cols-2 gap-2">
									{isConfirmingDelete && (
										<button
											type="button"
											className="btn btn-outline h-auto px-4 py-2"
											onClick={() => setIsConfirmingDelete(false)}
											disabled={isBusy}
										>
											Cancel
											<CancelIcon size="size-4" />
										</button>
									)}

									<button
										type="button"
										className={`btn btn-error h-auto px-4 py-2 ${
											isConfirmingDelete ? "" : "btn-outline col-span-2"
										}`}
										disabled={isBusy || !activeListId || lists.length <= 1}
										onClick={handleDelete}
									>
										{lists.length <= 1
											? "Can't delete only list"
											: isDeleting
												? "Deleting..."
												: isConfirmingDelete
													? "Confirm"
													: "Delete"}
										<TrashIcon size="size-4" />
									</button>
								</div>
							</div>
						</div>

						<Toast toasts={toasts} inline />
					</div>

					<div className="modal-action">
						<form method="dialog">
							<button
								type="submit"
								className="btn btn-outline h-auto px-4 py-2"
								disabled={isBusy}
							>
								Close
								<CloseIcon size="size-4" />
							</button>
						</form>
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
