export default function DeleteAllButton({
	onDeleteAll,
	compact = false,
	disabled = false,
}) {
	return (
		<button
			type="button"
			className={`btn btn-outline btn-error h-auto min-w-0 px-3 py-2 whitespace-normal ${
				compact ? "btn-sm min-h-8" : "min-h-12 w-full"
			}`}
			onClick={onDeleteAll}
			disabled={disabled}
		>
			Delete All
		</button>
	);
}
