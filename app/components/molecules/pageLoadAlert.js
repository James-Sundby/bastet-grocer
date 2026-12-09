export default function PageLoadAlert({ title, message }) {
	return (
		<section className="w-full">
			<div role="alert" className="alert alert-error alert-soft p-4 text-left">
				<div className="flex min-w-0 flex-col gap-1 wrap-break-word">
					<h1 className="font-bold">{title}</h1>
					<p className="text-sm">{message}</p>
				</div>
			</div>
		</section>
	);
}
