// @vitest-environment jsdom
import "../setup.js";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { logError } from "@/app/_utils/logger";
import QuickAddError from "@/app/(pages)/quick-add/error";
import ShoppingListError from "@/app/(pages)/shopping-list/error";
import Toast, { addToast } from "@/app/components/atoms/toast";
import PageLoadAlert from "@/app/components/molecules/pageLoadAlert";
import SyncWarning from "@/app/components/molecules/syncWarning";
import { GroceryPageSkeleton } from "@/app/components/skeletons/groceryPageSkeleton";

vi.mock("@/app/_utils/logger", () => ({ logError: vi.fn() }));
afterEach(() => vi.useRealTimers());

describe("Loading and recovery states", () => {
	it.each([
		["shopping-list", "Loading shopping list…", "Status", "Add to List"],
		["quick-add", "Loading quick adds…", "Add to List", "Status"],
	])(
		"renders the %s skeleton with hidden decorative layouts",
		(variant, message, included, excluded) => {
			const { container } = render(<GroceryPageSkeleton variant={variant} />);
			expect(screen.getByRole("status").textContent).toBe(message);
			const table = container.querySelector("table");
			expect(table.closest('[aria-hidden="true"]')).toBeTruthy();
			expect(table.querySelector("thead").textContent).toContain(included);
			expect(table.querySelector("thead").textContent).not.toContain(excluded);
			expect(table.querySelectorAll("tbody tr")).toHaveLength(6);
			expect(
				container.querySelector("aside").closest('[aria-hidden="true"]'),
			).toBeTruthy();
			expect(
				container.querySelector("ul").closest('[aria-hidden="true"]'),
			).toBeTruthy();
			expect(container.querySelectorAll("ul li")).toHaveLength(3);
			expect(screen.queryByRole("button")).toBeNull();
			expect(screen.queryByRole("table")).toBeNull();
			expect(
				[...container.querySelectorAll(".skeleton")].every((node) =>
					node.classList.contains("motion-reduce:animate-none"),
				),
			).toBe(true);
		},
	);
	it("announces the default shopping-list loading variant", () => {
		render(<GroceryPageSkeleton />);
		expect(screen.getByRole("status").textContent).toBe(
			"Loading shopping list…",
		);
	});
	it("exposes the page failure and manual recovery control", () => {
		render(
			<PageLoadAlert title="Unable to load" message="Check your connection." />,
		);
		const alert = screen.getByRole("alert");
		expect(alert.textContent).toContain("Unable to load");
		expect(alert.textContent).toContain("Check your connection.");
		expect(screen.getByRole("button", { name: "Try again" }).disabled).toBe(
			false,
		);
	});
	it.each([
		[
			ShoppingListError,
			"shoppingList.routeError",
			"Couldn't load your shopping list",
		],
		[QuickAddError, "quickAdd.routeError", "Couldn't load your quick adds"],
	])(
		"logs the route failure without exposing raw error text",
		(Boundary, operation, title) => {
			const error = new Error("private diagnostic details");
			render(<Boundary error={error} />);
			expect(logError).toHaveBeenCalledExactlyOnceWith(operation, error);
			expect(screen.getByRole("alert").textContent).toContain(title);
			expect(screen.queryByText(error.message)).toBeNull();
			expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
		},
	);
	it("announces stale data and protects a pending refresh from repeated clicks", async () => {
		let resolve;
		const pending = new Promise((done) => {
			resolve = done;
		});
		const onRetry = vi.fn(() => pending);
		render(<SyncWarning onRetry={onRetry} />);
		expect(screen.getByRole("status").textContent).toContain(
			"Showing the last loaded data",
		);
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		const refreshing = screen.getByRole("button", { name: "Refreshing..." });
		expect(refreshing.disabled).toBe(true);
		fireEvent.click(refreshing);
		expect(onRetry).toHaveBeenCalledTimes(1);
		await act(async () => resolve());
		expect(screen.getByRole("button", { name: "Retry" }).disabled).toBe(false);
	});
});

describe("Toast feedback", () => {
	it("renders nothing for an empty collection", () => {
		const { container } = render(<Toast />);
		expect(container.firstChild).toBeNull();
	});
	it("announces urgent and nonurgent messages with the correct live region", () => {
		render(
			<Toast
				toasts={[
					{ id: "1", type: "error", title: "Failed", message: "Try again" },
					{ id: "2", type: " WARNING ", title: "Warning" },
					{ id: "3", type: "success", title: "Saved" },
					{ id: "4", type: "unknown", title: "Notice" },
				]}
			/>,
		);
		for (const alert of screen.getAllByRole("alert"))
			expect(alert.getAttribute("aria-live")).toBe("assertive");
		for (const status of screen.getAllByRole("status"))
			expect(status.getAttribute("aria-live")).toBe("polite");
		expect(screen.getAllByRole("alert")).toHaveLength(2);
		expect(screen.getAllByRole("status")).toHaveLength(2);
		expect(
			screen
				.getByText("Notice")
				.closest('[role="status"]')
				.classList.contains("alert-info"),
		).toBe(true);
		expect(
			screen
				.getByText("Saved")
				.closest("[data-toast-placement]")
				.getAttribute("data-toast-placement"),
		).toBe("page");
	});
	it("caps the queue and expires only the matching toast", () => {
		vi.useFakeTimers();
		let toasts = [];
		const setToasts = (update) => {
			toasts = update(toasts);
		};
		addToast(setToasts, { id: "a", type: "error" });
		addToast(setToasts, { id: "b", type: "warning", duration: 100 });
		addToast(setToasts, { id: "c", type: "success" });
		addToast(setToasts, { id: "d" });
		expect(toasts.map((toast) => toast.id)).toEqual(["d", "c", "b"]);
		expect(toasts.map((toast) => toast.title)).toEqual([
			"Heads up",
			"Success",
			"Check this",
		]);
		vi.advanceTimersByTime(100);
		expect(toasts.map((toast) => toast.id)).toEqual(["d", "c"]);
		vi.advanceTimersByTime(3400);
		expect(toasts).toEqual([]);
	});
});
