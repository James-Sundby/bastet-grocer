import { CATEGORIES } from "@/app/constants/categories";

const categoryOrder = new Map(
	CATEGORIES.map((category, index) => [category.value, index]),
);

export function compareItemNames(a, b) {
	return a.name.localeCompare(b.name, undefined, {
		sensitivity: "base",
	});
}

export function compareItemCategories(a, b) {
	const aIndex = categoryOrder.get(a.category) ?? CATEGORIES.length;

	const bIndex = categoryOrder.get(b.category) ?? CATEGORIES.length;

	return aIndex - bIndex || compareItemNames(a, b);
}
