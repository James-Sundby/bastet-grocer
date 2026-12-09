import { getCategory } from "@/app/constants/categories";

export default function CategoryBadge({ category }) {
	const categoryInfo = getCategory(category);

	return (
		<span
			className={`badge badge-outline h-auto min-h-6 max-w-full px-2 py-0.5 text-left font-medium wrap-break-word whitespace-normal ${categoryInfo.badgeClass}`}
		>
			{categoryInfo.label}
		</span>
	);
}
