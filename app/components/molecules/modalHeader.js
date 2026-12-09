export default function ModalHeader({ titleId, title, children }) {
	return (
		<header className="flex shrink-0 items-center justify-between gap-3 border-b border-base-300 bg-base-200 px-4 py-3">
			<h2 id={titleId} className="text-lg font-bold wrap-break-word">
				{title}
			</h2>
			{children}
		</header>
	);
}
