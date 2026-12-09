"use client";

import { useEffect, useId, useRef } from "react";
import Toast from "../atoms/toast";
import ModalHeader from "./modalHeader";

export default function ConfirmModal({
	isOpen,
	title,
	message,
	confirmLabel = "Confirm",
	cancelLabel = "Cancel",
	onConfirm,
	onClose,
	isLoading = false,
	variant = "error",
	toasts,
}) {
	const modalRef = useRef(null);
	const titleId = useId();
	const messageId = useId();

	const confirmButtonClass = variant === "error" ? "btn-error" : "btn-primary";

	useEffect(() => {
		const modal = modalRef.current;

		if (!modal) return;

		if (isOpen && !modal.open) {
			modal.showModal();
		} else if (!isOpen && modal.open) {
			modal.close();
		}
	}, [isOpen]);

	const requestClose = () => {
		if (!isLoading) onClose?.();
	};

	return (
		<dialog
			ref={modalRef}
			className="modal"
			aria-labelledby={titleId}
			aria-describedby={messageId}
			data-inline-toasts={toasts ? "" : undefined}
			onCancel={(event) => {
				event.preventDefault();
				requestClose();
			}}
		>
			<div className="modal-box flex w-full max-w-md flex-col border border-base-300 bg-base-100 p-0">
				<ModalHeader titleId={titleId} title={title} />
				<div className="flex flex-col gap-4 p-4">
					<p id={messageId} className="text-sm text-base-content/75">
						{message}
					</p>
					<div className="grid grid-cols-2 gap-2">
						<button
							type="button"
							className="btn btn-outline h-auto px-4 py-2"
							onClick={requestClose}
							disabled={isLoading}
						>
							{cancelLabel}
						</button>
						<button
							type="button"
							className={`btn ${confirmButtonClass} h-auto px-4 py-2`}
							onClick={onConfirm}
							disabled={isLoading}
						>
							{isLoading ? "Working..." : confirmLabel}
						</button>
					</div>
					<Toast toasts={toasts} inline />
				</div>
			</div>

			<form method="dialog" className="modal-backdrop">
				<button type="button" aria-label="Close confirmation" onClick={requestClose} disabled={isLoading}>
					Close
				</button>
			</form>
		</dialog>
	);
}
