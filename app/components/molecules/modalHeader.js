export default function ModalHeader({
	titleId,
	title,
	variant = "primary",
	children,
}) {
	const headerColours =
		variant === "error"
			? "bg-error text-error-content"
			: "bg-primary text-primary-content";

	return (
		<header
			className={`flex shrink-0 items-center justify-between gap-3 px-4 py-3 ${headerColours}`}
		>
			<h2
				id={titleId}
				className="min-w-0 wrap-break-word text-lg font-bold leading-tight"
			>
				{title}
			</h2>
			{children}
		</header>
	);
}
