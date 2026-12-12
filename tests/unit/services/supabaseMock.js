import { vi } from "vitest";

// A small, isolated query builder stub. No network or database is involved.
export function createSupabaseMock({ data = null, error = null } = {}) {
	const response = { data, error };
	const query = {
		delete: vi.fn().mockReturnThis(),
		insert: vi.fn().mockReturnThis(),
		update: vi.fn().mockReturnThis(),
		upsert: vi.fn().mockReturnThis(),
		select: vi.fn().mockReturnThis(),
		eq: vi.fn().mockReturnThis(),
		order: vi.fn().mockReturnThis(),
		single: vi.fn().mockResolvedValue(response),
		maybeSingle: vi.fn().mockResolvedValue(response),
	};
	const supabase = {
		from: vi.fn().mockReturnValue(query),
		rpc: vi.fn().mockReturnValue(query),
	};

	return { supabase, query, response };
}
