import { describe, expect, it } from "vitest";
import {
	buildListHref,
	buildListUrl,
	resolveActiveList,
} from "@/app/_utils/listSelection";

describe("resolveActiveList", () => {
	const lists = [
		{ id: "list-1", title: "Shopping List" },
		{ id: "list-2", title: "Costco" },
		{ id: "list-3", title: "Weekend Shopping" },
	];

	it("returns the requested shopping list", () => {
		expect(resolveActiveList(lists, "list-2")).toEqual(lists[1]);
	});

	it("returns the first list when no ID is provided", () => {
		expect(resolveActiveList(lists)).toEqual(lists[0]);
	});

	it("returns the first list when the requested ID is null", () => {
		expect(resolveActiveList(lists, null)).toEqual(lists[0]);
	});

	it("returns the first list when the requested ID is unknown", () => {
		expect(resolveActiveList(lists, "unknown")).toEqual(lists[0]);
	});

	it("returns the first remaining list when the selected list is deleted", () => {
		const remainingLists = lists.filter((list) => list.id !== "list-2");

		expect(resolveActiveList(remainingLists, "list-2")).toEqual(lists[0]);
	});

	it("returns null when no shopping lists exist", () => {
		expect(resolveActiveList([], "list-1")).toBeNull();
	});

	it("does not modify the original shopping lists", () => {
		const originalLists = structuredClone(lists);

		resolveActiveList(lists, "list-2");

		expect(lists).toEqual(originalLists);
	});
});

describe("buildListUrl", () => {
	const baseUrl = "http://localhost:3000/shopping-list";

	it("adds the selected list to the URL", () => {
		expect(buildListUrl(baseUrl, "list-2")).toBe("/shopping-list?list=list-2");
	});

	it("replaces the previously selected list", () => {
		expect(buildListUrl(`${baseUrl}?list=list-1`, "list-2")).toBe(
			"/shopping-list?list=list-2",
		);
	});

	it("preserves unrelated search parameters", () => {
		expect(buildListUrl(`${baseUrl}?sort=name&list=list-1`, "list-2")).toBe(
			"/shopping-list?sort=name&list=list-2",
		);
	});

	it("preserves the URL hash", () => {
		expect(buildListUrl(`${baseUrl}#items`, "list-2")).toBe(
			"/shopping-list?list=list-2#items",
		);
	});

	it("replaces duplicate list parameters", () => {
		expect(buildListUrl(`${baseUrl}?list=list-1&list=list-3`, "list-2")).toBe(
			"/shopping-list?list=list-2",
		);
	});

	it("preserves both search parameters and the URL hash", () => {
		expect(
			buildListUrl(`${baseUrl}?sort=name&list=list-1#items`, "list-2"),
		).toBe("/shopping-list?sort=name&list=list-2#items");
	});

	it("does not duplicate the currently selected list", () => {
		expect(buildListUrl(`${baseUrl}?list=list-2`, "list-2")).toBe(
			"/shopping-list?list=list-2",
		);
	});
});

describe("buildListHref", () => {
	it.each(["/shopping-list", "/quick-add"])(
		"carries the active list to %s",
		(pathname) => {
			expect(buildListHref(pathname, "list-2")).toBe(`${pathname}?list=list-2`);
		},
	);

	it.each([undefined, null, ""])(
		"omits the list parameter when the ID is %s",
		(listId) => {
			expect(buildListHref("/quick-add", listId)).toBe("/quick-add");
		},
	);

	it("encodes the ID as a single query parameter", () => {
		const href = buildListHref("/shopping-list", "list &sort=other#test");
		const url = new URL(href, "http://localhost:3000");
		expect(url.searchParams.get("list")).toBe("list &sort=other#test");
		expect([...url.searchParams.keys()]).toEqual(["list"]);
		expect(url.hash).toBe("");
	});
});
