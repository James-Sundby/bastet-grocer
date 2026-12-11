const DEFAULT_TOAST_DURATION = 3500;
const MAX_TOASTS = 3;

const alertClassByType = {
	success: "alert-success",
	error: "alert-error",
	info: "alert-info",
	warning: "alert-warning",
};

const defaultTitleByType = {
	success: "Success",
	error: "Something went wrong",
	info: "Heads up",
	warning: "Check this",
};

function normalizeToastType(type) {
	return String(type ?? "info")
		.trim()
		.toLowerCase();
}

export function addToast(setToasts, toast) {
	const id =
		toast.id ??
		globalThis.crypto?.randomUUID?.() ??
		`${Date.now()}-${Math.random()}`;

	const type = normalizeToastType(toast.type);

	const newToast = {
		id,
		type,
		title: toast.title ?? defaultTitleByType[type] ?? "Notice",
		message: toast.message,
	};

	setToasts((currentToasts) =>
		[newToast, ...currentToasts].slice(0, MAX_TOASTS),
	);

	setTimeout(() => {
		setToasts((currentToasts) =>
			currentToasts.filter((toast) => toast.id !== id),
		);
	}, toast.duration ?? DEFAULT_TOAST_DURATION);
}

export default function Toast({ toasts = [], inline = false }) {
	if (!toasts.length) return null;

	const containerClass = inline
		? "flex w-full flex-col gap-2"
		: "toast toast-top toast-center z-100 w-full max-w-md px-4 pt-[env(safe-area-inset-top)]";

	return (
		<div
			data-toast-placement={inline ? "inline" : "page"}
			className={containerClass}
		>
			{toasts.map((toast) => {
				const type = normalizeToastType(toast.type);
				const alertClass = alertClassByType[type] ?? "alert-info";
				const isUrgent = type === "error" || type === "warning";

				return (
					<div
						key={toast.id}
						role={isUrgent ? "alert" : "status"}
						aria-live={isUrgent ? "assertive" : "polite"}
						aria-atomic="true"
						className={`alert ${alertClass} alert-soft alert-vertical sm:alert-horizontal w-full items-start gap-2 border border-base-300 p-3 text-left shadow-sm`}
					>
						<div className="flex min-w-0 flex-col gap-1 wrap-break-word">
							<p className="font-bold">{toast.title}</p>
							{toast.message && <p className="text-sm">{toast.message}</p>}
						</div>
					</div>
				);
			})}
		</div>
	);
}
