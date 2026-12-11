import { describe, expect, it } from "vitest";
import {
	createList,
	deleteList,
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
