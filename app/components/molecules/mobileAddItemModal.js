"use client";

import { useId, useRef } from "react";
import Toast from "@/app/components/atoms/toast";
import MobileNewItemForm from "./mobileNewItemForm";

export default function MobileAddItemModal({
	onAddItem,
	suggestCategory,
	rememberCategoryPreference,
	toasts,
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
				data-inline-toasts
			>
				<div className="modal-box flex w-full max-w-none flex-col gap-3 p-4">
					<div className="flex items-center justify-between border-b border-base-300 pb-3">
						<h2 id={titleId} className="text-lg font-bold">
							Adding Items
						</h2>

						<form method="dialog">
							<button
								type="submit"
								className="btn btn-outline btn-sm h-auto px-4 py-2"
							>
								Done
							</button>
						</form>
					</div>

					<MobileNewItemForm
						onAddItem={onAddItem}
						suggestCategory={suggestCategory}
						rememberCategoryPreference={rememberCategoryPreference}
					/>

					<Toast toasts={toasts} inline />
				</div>

				<form method="dialog" className="modal-backdrop">
					<button type="submit" aria-label="Close modal">
						Close
					</button>
				</form>
			</dialog>
		</>
	);
}
