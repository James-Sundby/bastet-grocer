export function getHouseholdPermissions(orgRole) {
	const isAdmin = orgRole === "org:admin" || orgRole === "admin";

	const isMember = orgRole === "org:member" || orgRole === "member";

	const canContribute = isAdmin || isMember;

	return {
		isAdmin,
		isMember,
		canContribute,
		canManageLists: isAdmin,
		canDeleteItems: isAdmin,
		canManageCategoryPreferences: isAdmin,
		canManageHousehold: isAdmin,
	};
}
