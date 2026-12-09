export function resolveActiveList(lists, requestedListId) {
	return lists.find((list) => list.id === requestedListId) ?? lists[0] ?? null;
}

export function buildListUrl(currentUrl, listId) {
	const url = new URL(currentUrl);
	url.searchParams.set("list", listId);
	return url.pathname + url.search + url.hash;
}
