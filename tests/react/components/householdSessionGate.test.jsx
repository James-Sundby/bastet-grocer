// @vitest-environment jsdom
import "../setup.js";
import { useAuth, useSession } from "@clerk/nextjs";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logError } from "@/app/_utils/logger";
import HouseholdSessionGate from "@/app/components/molecules/householdSessionGate";

vi.mock("@clerk/nextjs", () => ({ useAuth: vi.fn(), useSession: vi.fn() }));
vi.mock("@/app/_utils/logger", () => ({ logError: vi.fn() }));

const session = { id: "session-a", getToken: vi.fn() };
const readyAuth = {
	isLoaded: true,
	isSignedIn: true,
	orgId: "org-a",
	userId: "user-a",
	sessionId: session.id,
	orgRole: "org:member",
};

function setup(overrides = {}) {
	const children = vi.fn(() => <div>Household content</div>);
	const props = {
		orgId: "org-a",
		userId: "user-a",
		variant: "shopping-list",
		...overrides,
	};
	const view = render(
		<HouseholdSessionGate {...props}>{children}</HouseholdSessionGate>,
		{ reactStrictMode: true },
	);
	return {
		...view,
		children,
		update: (next = {}) =>
			view.rerender(
				<HouseholdSessionGate {...props} {...next}>
					{children}
				</HouseholdSessionGate>,
			),
	};
}

beforeEach(() => {
	vi.useFakeTimers();
	vi.mocked(useAuth).mockReturnValue(readyAuth);
	vi.mocked(useSession).mockReturnValue({
		isLoaded: true,
		isSignedIn: true,
		session,
	});
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

describe("HouseholdSessionGate", () => {
	it("renders content with the matching session and role", () => {
		const { children } = setup();
		expect(screen.getByText("Household content")).toBeTruthy();
		expect(children).toHaveBeenCalledWith({ session, orgRole: "org:member" });
		expect(screen.queryByRole("status")).toBeNull();
	});

	it.each(["org:admin", "admin", "member"])("supports role %s", (orgRole) => {
		vi.mocked(useAuth).mockReturnValue({ ...readyAuth, orgRole });
		const { children } = setup();
		expect(children).toHaveBeenCalledWith({ session, orgRole });
	});

	it("shows the shopping list skeleton while authentication loads", () => {
		vi.mocked(useAuth).mockReturnValue({ ...readyAuth, isLoaded: false });
		const { children } = setup();
		expect(screen.getByRole("status").textContent).toBe(
			"Loading shopping list…",
		);
		expect(children).not.toHaveBeenCalled();
	});

	it("shows the Quick Add skeleton while the session loads", () => {
		vi.mocked(useSession).mockReturnValue({ isLoaded: false });
		const { children } = setup({ variant: "quick-add" });
		expect(screen.getByRole("status").textContent).toBe("Loading quick adds…");
		expect(children).not.toHaveBeenCalled();
	});

	it.each([
		{ orgId: "org-b" },
		{ userId: "user-b" },
		{ sessionId: "session-b" },
		{ orgRole: undefined },
	])("withholds household content for mismatched auth %j", (overrides) => {
		vi.mocked(useAuth).mockReturnValue({ ...readyAuth, ...overrides });
		const { children } = setup();
		expect(screen.getByRole("status")).toBeTruthy();
		expect(children).not.toHaveBeenCalled();
	});

	it("shows sign-in recovery when signed out", () => {
		vi.mocked(useAuth).mockReturnValue({ ...readyAuth, isSignedIn: false });
		const { children } = setup();
		expect(screen.getByRole("alert").textContent).toContain("Sign in required");
		expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
		expect(children).not.toHaveBeenCalled();
	});

	it("blocks an unsupported role", () => {
		vi.mocked(useAuth).mockReturnValue({ ...readyAuth, orgRole: "org:viewer" });
		const { children } = setup();
		expect(screen.getByRole("alert").textContent).toContain(
			"Household access unavailable",
		);
		expect(children).not.toHaveBeenCalled();
	});

	it("offers manual recovery after eight seconds and recovers when ready", () => {
		vi.mocked(useAuth).mockReturnValue({ ...readyAuth, isLoaded: false });
		const { update, children } = setup();
		act(() => vi.advanceTimersByTime(7999));
		expect(screen.getByRole("status")).toBeTruthy();
		expect(logError).not.toHaveBeenCalled();
		act(() => vi.advanceTimersByTime(1));
		expect(screen.getByRole("alert").textContent).toContain(
			"Couldn't connect to your household",
		);
		expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
		expect(logError).toHaveBeenCalledTimes(1);
		expect(logError).toHaveBeenCalledWith(
			"household.session",
			expect.any(Error),
		);
		expect(children).not.toHaveBeenCalled();
		vi.mocked(useAuth).mockReturnValue(readyAuth);
		update();
		expect(screen.getByText("Household content")).toBeTruthy();
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("cancels the wait timer when authentication becomes ready early", () => {
		vi.mocked(useAuth).mockReturnValue({ ...readyAuth, isLoaded: false });
		const { update } = setup();
		act(() => vi.advanceTimersByTime(4000));
		vi.mocked(useAuth).mockReturnValue(readyAuth);
		update();
		act(() => vi.advanceTimersByTime(8000));
		expect(logError).not.toHaveBeenCalled();
		expect(screen.getByText("Household content")).toBeTruthy();
	});

	it("restarts the timeout when the expected household changes", () => {
		vi.mocked(useAuth).mockReturnValue({ ...readyAuth, isLoaded: false });
		const { update } = setup();
		act(() => vi.advanceTimersByTime(6000));
		update({ orgId: "org-b" });
		act(() => vi.advanceTimersByTime(2000));
		expect(screen.getByRole("status")).toBeTruthy();
		expect(logError).not.toHaveBeenCalled();
		act(() => vi.advanceTimersByTime(6000));
		expect(screen.getByRole("alert")).toBeTruthy();
		expect(logError).toHaveBeenCalledTimes(1);
	});

	it("removes previously rendered household content during a scope change", () => {
		const { update } = setup();
		update({ orgId: "org-b" });
		expect(screen.queryByText("Household content")).toBeNull();
		expect(screen.getByRole("status")).toBeTruthy();
	});

	it("clears the wait timer on unmount", () => {
		vi.mocked(useAuth).mockReturnValue({ ...readyAuth, isLoaded: false });
		const { unmount } = setup();
		unmount();
		act(() => vi.advanceTimersByTime(8000));
		expect(logError).not.toHaveBeenCalled();
	});
});
