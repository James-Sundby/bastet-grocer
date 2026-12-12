import { describe, expect, it } from "vitest";
import {
	createList,
	deleteList,
	ensureDefaultList,
	getLists,
	loadHouseholdLists,
	renameList,
} from "@/app/_services/list-service";
import { getFriendlyErrorMessage } from "@/app/_utils/errorHandling";
import { createSupabaseMock } from "./supabaseMock";

const row = {
	id: "list-1",
	title: "Groceries",
	created_at: "2026-01-01T00:00:00Z",
	updated_at: "2026-01-02T00:00:00Z",
};
const mappedRow = {
	id: row.id,
	title: row.title,
	createdAt: row.created_at,
	updatedAt: row.updated_at,
};

describe("renameList", () => {
	it("returns the updated list with its normalized title", async () => {
		const { supabase, query } = createSupabaseMock({ data: row });
		expect(await renameList(supabase, row.id, " Groceries ")).toEqual(
			mappedRow,
		);
		expect(supabase.from).toHaveBeenCalledExactlyOnceWith("lists");
		expect(query.update).toHaveBeenCalledExactlyOnceWith({
			title: "Groceries",
		});
		expect(query.select).toHaveBeenCalledExactlyOnceWith(
			"id, title, created_at, updated_at",
		);
		expect(query.eq).toHaveBeenCalledWith("id", row.id);
		expect(query.maybeSingle).toHaveBeenCalledTimes(1);
	});
	it("explains a missing or inaccessible list", async () => {
		const { supabase } = createSupabaseMock();
		await expect(renameList(supabase, row.id, row.title)).rejects.toThrow(
			"This shopping list is no longer available or cannot be renamed. Refresh your lists and try again.",
		);
	});
	it("preserves a real database error", async () => {
		const error = { code: "42501", message: "Private permission details" };
		const { supabase } = createSupabaseMock({ error });
		await expect(renameList(supabase, row.id, row.title)).rejects.toBe(error);
	});
	it("rejects an empty title before contacting the database", async () => {
		const { supabase } = createSupabaseMock();
		await expect(renameList(supabase, row.id, "  ")).rejects.toThrow(
			"List title is required.",
		);
		expect(supabase.from).not.toHaveBeenCalled();
	});
});

describe("createList", () => {
	it("keeps successful creation unchanged", async () => {
		const { supabase, query } = createSupabaseMock({ data: row });
		expect(await createList(supabase, "org-1", " Groceries ")).toEqual(
			mappedRow,
		);
		expect(supabase.from).toHaveBeenCalledExactlyOnceWith("lists");
		expect(query.insert).toHaveBeenCalledExactlyOnceWith({
			org_id: "org-1",
			title: row.title,
		});
		expect(query.select).toHaveBeenCalledExactlyOnceWith(
			"id, title, created_at, updated_at",
		);
		expect(query.single).toHaveBeenCalledTimes(1);
	});
});

describe("deleteList", () => {
	it("preserves the last-list restriction", async () => {
		const error = {
			code: "P0001",
			message: "Every household needs at least one shopping list.",
		};
		const { supabase } = createSupabaseMock();
		supabase.rpc.mockResolvedValue({ data: null, error });
		await expect(deleteList(supabase, row.id)).rejects.toBe(error);
		expect(getFriendlyErrorMessage(error, "Could not delete list.")).toBe(
			error.message,
		);
	});
	it("returns the contextual missing-list message without losing the raw error", async () => {
		const error = { code: "P0001", message: "Shopping list not found." };
		const { supabase } = createSupabaseMock();
		supabase.rpc.mockResolvedValue({ data: null, error });
		await expect(deleteList(supabase, row.id)).rejects.toBe(error);
		expect(getFriendlyErrorMessage(error, "Could not delete list.")).toBe(
			"This shopping list is no longer available. Refresh your lists and try again.",
		);
	});
});

describe("invalid list titles", () => {
	it("rejects a non-text title before creation", async () => {
		const { supabase } = createSupabaseMock();
		await expect(createList(supabase, "org-1", 42)).rejects.toThrow(
			"List title must be text.",
		);
		expect(supabase.from).not.toHaveBeenCalled();
	});
	it("rejects an overlong title before renaming", async () => {
		const { supabase } = createSupabaseMock();
		await expect(renameList(supabase, row.id, "a".repeat(51))).rejects.toThrow(
			"List title must be 50 characters or less.",
		);
		expect(supabase.from).not.toHaveBeenCalled();
	});
});

function initializationMock(reads, rpcError = null) {
	const { supabase, query } = createSupabaseMock({
		data: row,
		error: rpcError,
	});
	let index = 0;
	query.order.mockImplementation(async () => reads[index++]);
	return { supabase, query };
}

describe("loadHouseholdLists", () => {
	it("returns existing lists without creating a default", async () => {
		const { supabase, query } = initializationMock([
			{ data: [row], error: null },
		]);
		expect(await loadHouseholdLists(supabase, "org-a", () => true)).toEqual([
			mappedRow,
		]);
		expect(query.eq).toHaveBeenCalledWith("org_id", "org-a");
		expect(supabase.rpc).not.toHaveBeenCalled();
	});

	it("initializes an empty household and reloads the full list collection", async () => {
		const { supabase, query } = initializationMock([
			{ data: [], error: null },
			{ data: [row], error: null },
		]);
		expect(await loadHouseholdLists(supabase, "org-a", () => true)).toEqual([
			mappedRow,
		]);
		expect(supabase.rpc).toHaveBeenCalledWith("ensure_default_list");
		expect(query.order).toHaveBeenCalledTimes(2);
	});

	it("never initializes a disposed collection", async () => {
		const { supabase } = initializationMock([{ data: [], error: null }]);
		expect(await loadHouseholdLists(supabase, "org-a", () => false)).toEqual(
			[],
		);
		expect(supabase.rpc).not.toHaveBeenCalled();
	});

	it("does not reload an obsolete collection after initialization", async () => {
		const { supabase, query } = initializationMock([{ data: [], error: null }]);
		let checks = 0;
		expect(
			await loadHouseholdLists(supabase, "org-a", () => ++checks === 1),
		).toEqual([]);
		expect(supabase.rpc).toHaveBeenCalledTimes(1);
		expect(query.order).toHaveBeenCalledTimes(1);
	});

	it("does not initialize after a failed first read", async () => {
		const error = { code: "42501" };
		const { supabase } = initializationMock([{ data: null, error }]);
		await expect(
			loadHouseholdLists(supabase, "org-a", () => true),
		).rejects.toBe(error);
		expect(supabase.rpc).not.toHaveBeenCalled();
	});

	it("preserves a failed initialization RPC", async () => {
		const error = { code: "42501" };
		const { supabase, query } = initializationMock(
			[{ data: [], error: null }],
			error,
		);
		await expect(
			loadHouseholdLists(supabase, "org-a", () => true),
		).rejects.toBe(error);
		expect(query.order).toHaveBeenCalledTimes(1);
	});

	it("reports an empty collection after initialization", async () => {
		const { supabase } = initializationMock([
			{ data: [], error: null },
			{ data: [], error: null },
		]);
		await expect(
			loadHouseholdLists(supabase, "org-a", () => true),
		).rejects.toThrow("No household shopping lists are available.");
	});
});

const columns = "id, title, created_at, updated_at";
const unexpected = { code: "XX000", message: "Private database details" };

describe("getLists", () => {
	it("scopes reads to the organization and returns mapped rows in query order", async () => {
		const second = { ...row, id: "list-2", title: "Weekly shop" };
		const { supabase, query, response } = createSupabaseMock({
			data: [row, second],
		});
		query.order.mockResolvedValueOnce(response);
		expect(await getLists(supabase, "org-1")).toEqual([
			mappedRow,
			{ ...mappedRow, id: "list-2", title: "Weekly shop" },
		]);
		expect(supabase.from).toHaveBeenCalledExactlyOnceWith("lists");
		expect(query.select).toHaveBeenCalledExactlyOnceWith(columns);
		expect(query.eq).toHaveBeenCalledExactlyOnceWith("org_id", "org-1");
		expect(query.order).toHaveBeenCalledExactlyOnceWith("created_at", {
			ascending: true,
		});
	});

	it("returns an empty array when the household has no lists", async () => {
		const { supabase, query, response } = createSupabaseMock({ data: [] });
		query.order.mockResolvedValueOnce(response);
		expect(await getLists(supabase, "org-1")).toEqual([]);
	});

	it("preserves database read errors", async () => {
		const { supabase, query, response } = createSupabaseMock({
			error: unexpected,
		});
		query.order.mockResolvedValueOnce(response);
		await expect(getLists(supabase, "org-1")).rejects.toBe(unexpected);
	});
});

describe("list mutation contracts", () => {
	it("uses the default title when none is supplied", async () => {
		const { supabase, query } = createSupabaseMock({
			data: { ...row, title: "Shopping List" },
		});
		expect(await createList(supabase, "org-1")).toEqual({
			...mappedRow,
			title: "Shopping List",
		});
		expect(query.insert).toHaveBeenCalledExactlyOnceWith({
			org_id: "org-1",
			title: "Shopping List",
		});
	});

	it("preserves a database creation failure", async () => {
		const { supabase } = createSupabaseMock({ error: unexpected });
		await expect(createList(supabase, "org-1", row.title)).rejects.toBe(
			unexpected,
		);
	});

	it("returns the deleted list ID from the RPC", async () => {
		const { supabase, query } = createSupabaseMock();
		supabase.rpc.mockResolvedValueOnce({ data: row.id, error: null });
		expect(await deleteList(supabase, row.id)).toBe(row.id);
		expect(supabase.rpc).toHaveBeenCalledExactlyOnceWith(
			"delete_grocery_list",
			{ p_list_id: row.id },
		);
		expect(query.delete).not.toHaveBeenCalled();
		expect(supabase.from).not.toHaveBeenCalled();
	});

	it("rejects a missing deletion result", async () => {
		const { supabase } = createSupabaseMock();
		supabase.rpc.mockResolvedValueOnce({ data: null, error: null });
		await expect(deleteList(supabase, row.id)).rejects.toThrow(
			"Shopping list could not be deleted.",
		);
	});

	it("maps the default list returned by the initialization RPC", async () => {
		const { supabase, query } = createSupabaseMock({ data: row });
		expect(await ensureDefaultList(supabase)).toEqual(mappedRow);
		expect(supabase.rpc).toHaveBeenCalledExactlyOnceWith("ensure_default_list");
		expect(query.single).toHaveBeenCalledTimes(1);
	});
});

describe("missing list identifiers", () => {
	it.each([
		[
			"read",
			(client) => getLists(client, null),
			"Organization ID is required.",
		],
		[
			"create",
			(client) => createList(client, null, row.title),
			"Organization ID is required.",
		],
		[
			"rename",
			(client) => renameList(client, null, row.title),
			"List ID is required.",
		],
		["delete", (client) => deleteList(client, null), "List ID is required."],
	])(
		"rejects %s before contacting the database",
		async (_label, operation, message) => {
			const { supabase } = createSupabaseMock();
			await expect(operation(supabase)).rejects.toThrow(message);
			expect(supabase.from).not.toHaveBeenCalled();
			expect(supabase.rpc).not.toHaveBeenCalled();
		},
	);
});

describe("household initialization reload", () => {
	it("preserves a failed reload after a successful initialization", async () => {
		const { supabase, query } = initializationMock([
			{ data: [], error: null },
			{ data: null, error: unexpected },
		]);
		await expect(
			loadHouseholdLists(supabase, "org-a", () => true),
		).rejects.toBe(unexpected);
		expect(supabase.rpc).toHaveBeenCalledExactlyOnceWith("ensure_default_list");
		expect(query.eq).toHaveBeenCalledTimes(2);
		expect(query.eq).toHaveBeenNthCalledWith(1, "org_id", "org-a");
		expect(query.eq).toHaveBeenNthCalledWith(2, "org_id", "org-a");
	});
});
