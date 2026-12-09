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
				className="btn btn-lg btn-primary w-full"
			>
				Add New Item
			</button>

			<dialog
				ref={modalRef}
				className="modal modal-top"
				aria-labelledby={titleId}
				data-inline-toasts
			>
				<div className="modal-box flex w-full max-w-none flex-col p-0">
					<header className="flex shrink-0 items-center justify-between gap-3 border-b border-base-300 bg-base-200 px-4 py-3">
						<h2 id={titleId} className="text-lg font-bold">
							Adding Items to Shopping List
						</h2>

						<form method="dialog">
							<button
								type="submit"
								className="btn btn-neutral h-auto px-4 py-2"
							>
								Done
							</button>
						</form>
					</header>

					<div className="flex flex-col gap-3 p-4">
						<MobileNewItemForm
							onAddItem={onAddItem}
							suggestCategory={suggestCategory}
							rememberCategoryPreference={rememberCategoryPreference}
						/>

						<Toast toasts={toasts} inline />
					</div>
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
