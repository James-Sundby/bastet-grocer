import { describe, expect, it } from "vitest";
import {
	createList,
	deleteList,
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
		expect(query.update).toHaveBeenCalledWith({ title: "Groceries" });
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
		expect(await createList(supabase, "org-1", row.title)).toEqual(mappedRow);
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
