"use client";

import { useEffect, useId, useRef } from "react";
import { CancelIcon, TrashIcon } from "../atoms/icons";
import Toast from "../atoms/toast";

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
			<div className="modal-box border border-base-300 bg-base-100">
				<h2 id={titleId} className="text-xl font-bold">
					{title}
				</h2>

				<p id={messageId} className="mt-3 text-sm text-base-content/75">
					{message}
				</p>

				<div className="modal-action">
					<button
						type="button"
						className="btn btn-outline h-auto px-4 py-2 items-center"
						onClick={requestClose}
						disabled={isLoading}
					>
						{cancelLabel}
						<CancelIcon size="size-4" />
					</button>

					<button
						type="button"
						className={`btn ${confirmButtonClass} h-auto px-4 py-2`}
						onClick={onConfirm}
						disabled={isLoading}
					>
						{isLoading ? "Working..." : confirmLabel}
						<TrashIcon size="size-4" />
					</button>
				</div>

				{toasts?.length > 0 && (
					<div className="mt-3">
						<Toast toasts={toasts} inline />
					</div>
				)}
			</div>

			<form method="dialog" className="modal-backdrop">
				<button type="button" onClick={requestClose} disabled={isLoading}>
					Close
				</button>
			</form>
		</dialog>
	);
}
