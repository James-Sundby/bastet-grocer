import { CATEGORIES } from "@/app/constants/categories";
import { CATEGORY_KEYWORDS } from "@/app/constants/categoryKeywords";

const DEFAULT_CATEGORY = "other";

const validCategories = new Set(CATEGORIES.map((category) => category.value));

const keywordRules = Object.entries(CATEGORY_KEYWORDS)
	.flatMap(([category, terms]) =>
		terms.map((term) => ({
			category,
			term: normalizeForCategoryMatch(term),
		})),
	)
	// Longer phrases must win over shorter words.
	// For example, "ice cream" must be checked before "cream".
	.sort((first, second) => second.term.length - first.term.length);

export function normalizeItemNameKey(name) {
	return (typeof name === "string" ? name : "")
		.trim()
		.toLowerCase()
		.replace(/\s+/g, " ");
}

function normalizeForCategoryMatch(name) {
	return normalizeItemNameKey(name)
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-z0-9\s]/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

export function isValidItemCategory(category) {
	return validCategories.has(category);
}

export function suggestLocalCategory(name) {
	const normalizedName = normalizeForCategoryMatch(name);

	if (!normalizedName) {
		return null;
	}

	const searchableName = ` ${normalizedName} `;

	const matchingRule = keywordRules.find(({ term }) =>
		searchableName.includes(` ${term} `),
	);

	if (!matchingRule) {
		return null;
	}

	return {
		category: matchingRule.category,
		source: "keyword",
		matchedTerm: matchingRule.term,
	};
}

export function getItemCategorySuggestion(name, preferenceMap = new Map()) {
	const nameKey = normalizeItemNameKey(name);

	if (!nameKey) {
		return {
			category: DEFAULT_CATEGORY,
			source: "fallback",
			matchedTerm: null,
		};
	}

	const rememberedCategory = preferenceMap.get(nameKey);

	if (isValidItemCategory(rememberedCategory)) {
		return {
			category: rememberedCategory,
			source: "preference",
			matchedTerm: null,
		};
	}

	const localSuggestion = suggestLocalCategory(name);

	if (localSuggestion) {
		return localSuggestion;
	}

	return {
		category: DEFAULT_CATEGORY,
		source: "fallback",
		matchedTerm: null,
	};
}
