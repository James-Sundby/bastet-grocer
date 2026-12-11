export default function ClearCompletedButton({
	onClearCompleted,
	count,
	compact = false,
	disabled = false,
}) {
	const itemLabel = count === 1 ? "Item" : "Items";

	return (
		<button
			type="button"
			className={`btn btn-neutral h-auto min-w-0 px-3 py-2 whitespace-normal ${
				compact ? "btn-sm min-h-8" : "min-h-12 w-full"
			}`}
			onClick={onClearCompleted}
			disabled={disabled}
		>
			Remove {count} Checked {itemLabel}
		</button>
	);
}
