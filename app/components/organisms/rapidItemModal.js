"use client";

import { useId, useRef } from "react";
import Toast from "@/app/components/atoms/toast";
import ModalHeader from "../molecules/modalHeader";
import RapidItemForm from "../molecules/rapidItemForm";

export default function RapidItemModal({
	onAddItem,
	disabled = false,
	isQuickAdd = false,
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
				disabled={disabled}
				className="btn btn-lg btn-primary w-full"
			>
				{isQuickAdd ? "Create Quick Add" : "Add Items"}
			</button>

			<dialog
				ref={modalRef}
				className="modal modal-top"
				aria-labelledby={titleId}
				data-inline-toasts={toasts ? "" : undefined}
			>
				<div className="modal-box flex w-full max-w-none flex-col border border-primary bg-base-100 p-0">
					<ModalHeader
						titleId={titleId}
						title={
							isQuickAdd
								? "Creating Quick Adds"
								: "Adding Items to Shopping List"
						}
					>
						<form method="dialog" className="shrink-0">
							<button type="submit" className="btn btn-neutral shrink-0 px-4">
								Done
							</button>
						</form>
					</ModalHeader>

					<div className="flex flex-col gap-3 p-4">
						{isQuickAdd && (
							<p className="text-sm text-base-content/70">
								Save items for future use. This does not add them to your
								shopping list.
							</p>
						)}
						<RapidItemForm
							isQuickAdd={isQuickAdd}
							onAddItem={onAddItem}
							disabled={disabled}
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
