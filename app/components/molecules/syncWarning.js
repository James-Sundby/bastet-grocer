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
		<div role="status" className="alert alert-warning alert-soft shrink-0">
			<span className="text-sm">
				Showing the last loaded data. Changes may not be up to date.
			</span>
			<button
				type="button"
				className="btn btn-sm btn-outline"
				disabled={isRetrying}
				onClick={handleRetry}
			>
				{isRetrying ? "Refreshing..." : "Retry"}
			</button>
		</div>
	);
}
