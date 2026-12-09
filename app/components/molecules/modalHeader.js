export default function ModalHeader({ titleId, title, children }) {
	return (
		<header className="flex shrink-0 items-center justify-between gap-3 border-b border-base-300 bg-base-200 px-4 py-3">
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
