"use client";

import { createClient } from "@supabase/supabase-js";
import { useMemo } from "react";
import { getHouseholdAccessToken } from "../_utils/householdSession";

export function useSupabaseClient(session, orgId) {
	return useMemo(() => {
		return createClient(
			process.env.NEXT_PUBLIC_SUPABASE_URL,
			process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
			{
				accessToken: () => getHouseholdAccessToken(session, orgId),
				realtime: {
					heartbeatIntervalMs: 15000,
				},
			},
		);
	}, [session, orgId]);
}
