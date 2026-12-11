"use client";

export default function PageLoadAlert({ title, message }) {
	return (
		<section className="w-full">
			<div
				role="alert"
				className="alert alert-error alert-soft flex flex-wrap items-center justify-between gap-3 p-4 text-left"
			>
				<div className="flex min-w-0 flex-1 basis-48 flex-col gap-1 wrap-break-word">
					<h1 className="font-bold">{title}</h1>
					<p className="text-sm">{message}</p>
				</div>
				<button
					type="button"
					className="btn btn-sm btn-soft btn-neutral shrink-0"
					onClick={() => window.location.reload()}
				>
					Try again
				</button>
			</div>
		</section>
	);
}
