"use client";

import { useId, useRef } from "react";
import MobileNewItemForm from "./mobileNewItemForm";

export default function MobileAddItemModal({
	onAddItem,
	suggestCategory,
	rememberCategoryPreference,
}) {
	const modalRef = useRef(null);
	const titleId = useId();

	const openModal = () => {
		const modal = modalRef.current;

		if (!modal || modal.open) return;

		modal.showModal();
		modal.querySelector('input[type="text"]')?.focus();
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
				className="modal modal-top"
				aria-labelledby={titleId}
			>
				<div className="modal-box w-full max-w-none p-4">
					<div className="mb-3 flex items-center justify-between">
						<h2 id={titleId} className="text-lg font-bold">
							Add Items
						</h2>

						<form method="dialog">
							<button type="submit" className="btn btn-ghost btn-sm">
								Done
							</button>
						</form>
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
