import { LIST_LIMITS } from "@/app/constants/limits";

export function normalizeListTitle(title) {
	if (title != null && typeof title !== "string") {
		throw new Error("List title must be text.");
	}
	const cleanTitle = title?.trim();

	if (!cleanTitle) {
		throw new Error("List title is required.");
	}

	if (cleanTitle.length > LIST_LIMITS.titleMaxLength) {
		throw new Error("List title must be 50 characters or less.");
	}

	return cleanTitle;
}
