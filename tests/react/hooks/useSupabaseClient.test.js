// @vitest-environment jsdom
import "../setup.js";
import { createClient } from "@supabase/supabase-js";
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSupabaseClient } from "@/app/_hooks/useSupabaseClient";
import { getHouseholdAccessToken } from "@/app/_utils/householdSession";

vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn() }));
vi.mock("@/app/_utils/householdSession", () => ({
	getHouseholdAccessToken: vi.fn(),
}));

beforeEach(() => {
	vi.resetAllMocks();
	vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid");
	vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "fictional-test-key");
	createClient.mockImplementation((_url, _key, options) => ({ options }));
});

afterEach(() => vi.unstubAllEnvs());

function setup() {
	const props = { session: { id: "session-a" }, orgId: "org-a" };
	return {
		props,
		...renderHook(({ session, orgId }) => useSupabaseClient(session, orgId), {
			initialProps: props,
		}),
	};
}

describe("useSupabaseClient", () => {
	it("configures a household-scoped token callback and the Realtime heartbeat", async () => {
		const { props, result } = setup();
		expect(createClient).toHaveBeenCalledWith(
			"https://example.invalid",
			"fictional-test-key",
			{
				accessToken: expect.any(Function),
				realtime: { heartbeatIntervalMs: 15000 },
			},
		);
		expect(getHouseholdAccessToken).not.toHaveBeenCalled();
		getHouseholdAccessToken.mockResolvedValue("fictional-token");
		await expect(result.current.options.accessToken()).resolves.toBe(
			"fictional-token",
		);
		expect(getHouseholdAccessToken).toHaveBeenCalledWith(
			props.session,
			"org-a",
		);
	});

	it("reuses the client for an unchanged session and household", () => {
		const { props, result, rerender } = setup();
		const original = result.current;
		rerender({ ...props });
		expect(result.current).toBe(original);
		expect(createClient).toHaveBeenCalledTimes(1);
	});

	it("creates a new client and token callback when the household changes", async () => {
		const { props, result, rerender } = setup();
		const original = result.current;
		rerender({ ...props, orgId: "org-b" });
		expect(result.current).not.toBe(original);
		await result.current.options.accessToken();
		expect(getHouseholdAccessToken).toHaveBeenLastCalledWith(
			props.session,
			"org-b",
		);
	});

	it("creates a new client when the Clerk session changes", async () => {
		const { props, result, rerender } = setup();
		const original = result.current;
		const session = { id: "session-b" };
		rerender({ ...props, session });
		expect(result.current).not.toBe(original);
		await result.current.options.accessToken();
		expect(getHouseholdAccessToken).toHaveBeenLastCalledWith(session, "org-a");
	});

	it("propagates token failures instead of substituting anonymous authentication", async () => {
		const { result } = setup();
		const error = new Error("Supabase access token is required.");
		getHouseholdAccessToken.mockRejectedValue(error);
		await expect(result.current.options.accessToken()).rejects.toBe(error);
	});
});
