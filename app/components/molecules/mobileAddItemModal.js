"use client";

import { useRef } from "react";
import MobileNewItemForm from "./mobileNewItemForm";

export default function MobileAddItemModal({
	onAddItem,
	suggestCategory,
	rememberCategoryPreference,
}) {
	const modalRef = useRef(null);

	const openModal = () => {
		const modal = modalRef.current;

		if (!modal || modal.open) return;

		modal.showModal();
		modal.querySelector('input[type="text"]')?.focus();
	};

	const closeModal = () => {
		modalRef.current?.close();
	};

	return (
		<>
			<button
				type="button"
				onClick={openModal}
				className="btn btn-primary w-full"
			>
				+ Add Items
			</button>

			<dialog
				ref={modalRef}
				className="modal modal-bottom"
				aria-labelledby="add-items-title"
			>
				<div className="modal-box w-full max-w-none p-4">
					<div className="mb-4 flex items-center justify-between">
						<h2 id="add-items-title" className="text-xl font-bold">
							Add Items
						</h2>

						<button
							type="button"
							onClick={closeModal}
							className="btn btn-ghost"
						>
							Done
						</button>
					</div>

					<MobileNewItemForm
						onAddItem={onAddItem}
						suggestCategory={suggestCategory}
						rememberCategoryPreference={rememberCategoryPreference}
					/>
				</div>
			</dialog>
		</>
	);
}
