export function resolveActiveList(lists, requestedListId) {
	return lists.find((list) => list.id === requestedListId) ?? lists[0] ?? null;
}

export function buildListUrl(currentUrl, listId) {
	const url = new URL(currentUrl);
	url.searchParams.set("list", listId);
	return url.pathname + url.search + url.hash;
}

// Links between grocery pages carry only the active list, not other page state.
export function buildListHref(pathname, listId) {
	if (!listId) return pathname;
	const params = new URLSearchParams({ list: listId });
	return `${pathname}?${params}`;
}
