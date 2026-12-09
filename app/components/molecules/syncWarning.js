"use client";

import { useState } from "react";

export default function SyncWarning({ onRetry }) {
	const [isRetrying, setIsRetrying] = useState(false);

	const handleRetry = async () => {
		if (isRetrying) return;
		setIsRetrying(true);
		try {
			await onRetry();
		} finally {
			setIsRetrying(false);
		}
	};

	return (
		<div
			role="status"
			className="alert alert-warning alert-soft flex shrink-0 flex-wrap items-center justify-between gap-2 p-3"
		>
			<span className="min-w-0 flex-1 basis-48 text-sm">
				Showing the last loaded data. Changes may not be up to date.
			</span>
			<button
				type="button"
				className="btn btn-sm btn-soft btn-neutral shrink-0"
				disabled={isRetrying}
				onClick={handleRetry}
			>
				{isRetrying ? "Refreshing..." : "Retry"}
			</button>
		</div>
	);
}
