import { describe, expect, it } from "vitest";
import { getHouseholdPermissions } from "@/app/_utils/householdPermissions";

describe("getHouseholdPermissions", () => {
	const adminPermissions = {
		isAdmin: true,
		isMember: false,
		canContribute: true,
		canManageLists: true,
		canDeleteItems: true,
		canManageCategoryPreferences: true,
		canManageHousehold: true,
	};

	const memberPermissions = {
		isAdmin: false,
		isMember: true,
		canContribute: true,
		canManageLists: false,
		canDeleteItems: false,
		canManageCategoryPreferences: false,
		canManageHousehold: false,
	};

	const deniedPermissions = {
		isAdmin: false,
		isMember: false,
		canContribute: false,
		canManageLists: false,
		canDeleteItems: false,
		canManageCategoryPreferences: false,
		canManageHousehold: false,
	};

	it.each(["org:admin", "admin"])(
		"grants administrator permissions to %s",
		(role) => {
			expect(getHouseholdPermissions(role)).toEqual(adminPermissions);
		},
	);

	it.each(["org:member", "member"])(
		"grants member permissions to %s",
		(role) => {
			expect(getHouseholdPermissions(role)).toEqual(memberPermissions);
		},
	);

	it.each(["org:guest", "guest", "owner", "unknown", "", null, undefined])(
		"denies permissions for unsupported role %s",
		(role) => {
			expect(getHouseholdPermissions(role)).toEqual(deniedPermissions);
		},
	);

	it.each(["ADMIN", "Admin", " org:admin "])(
		"does not grant permissions to malformed role %s",
		(role) => {
			expect(getHouseholdPermissions(role)).toEqual(deniedPermissions);
		},
	);
});
