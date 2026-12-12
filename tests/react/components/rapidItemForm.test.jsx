// @vitest-environment jsdom
import "../setup.js";
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { logError } from "@/app/_utils/logger";
import RapidItemForm from "@/app/components/molecules/rapidItemForm";

vi.mock("@/app/_utils/logger", () => ({ logError: vi.fn() }));

function setup(overrides = {}) {
	const props = {
		onAddItem: vi.fn().mockResolvedValue(true),
		suggestCategory: vi.fn(() => ({ category: "dairy", source: "keyword" })),
		rememberCategoryPreference: vi.fn().mockResolvedValue(undefined),
		...overrides,
	};
	return {
		...render(<RapidItemForm {...props} />, { reactStrictMode: true }),
		...props,
	};
}
const nameField = () => screen.getByRole("textbox", { name: "Item name" });
const addButton = () => screen.getByRole("button", { name: "Add item" });
const enterName = (value = "Milk") =>
	fireEvent.change(nameField(), { target: { value } });
const expand = () =>
	fireEvent.click(screen.getByRole("button", { name: "Show item details" }));
const noteField = () => screen.getByRole("textbox", { name: /note/i });

function deferred() {
	let resolve;
	const promise = new Promise((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

describe("RapidItemForm", () => {
	it("starts with an empty draft and disables blank submissions", () => {
		const { onAddItem } = setup();
		expect(addButton().disabled).toBe(true);
		enterName("   ");
		expect(addButton().disabled).toBe(true);
		fireEvent.submit(nameField().form);
		expect(onAddItem).not.toHaveBeenCalled();
	});

	it("submits normalized shopping data and resets the successful draft", async () => {
		const { onAddItem, rememberCategoryPreference } = setup();
		enterName("  Milk  ");
		fireEvent.click(addButton());
		await waitFor(() => expect(nameField().value).toBe(""));
		expect(onAddItem).toHaveBeenCalledExactlyOnceWith({
			name: "Milk",
			quantity: 1,
			category: "dairy",
			note: "",
			completed: false,
		});
		expect(rememberCategoryPreference).not.toHaveBeenCalled();
	});

	it("saves a Quick Add without a shopping completion field", async () => {
		const { onAddItem } = setup({ isQuickAdd: true });
		enterName();
		fireEvent.click(screen.getByRole("button", { name: "Save Quick Add" }));
		await waitFor(() => expect(nameField().value).toBe(""));
		expect(onAddItem).toHaveBeenCalledExactlyOnceWith({
			name: "Milk",
			quantity: 1,
			category: "dairy",
			note: "",
		});
	});

	it("preserves expanded details when toggling them closed and open", () => {
		setup();
		enterName();
		expand();
		expect(screen.getByText("Suggested from the item name")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Increase quantity" }));
		fireEvent.change(noteField(), { target: { value: "Organic" } });
		fireEvent.click(screen.getByRole("button", { name: "Hide item details" }));
		expect(screen.queryByRole("combobox")).toBeNull();
		expect(screen.getByText(/Qty: 2.*Dairy.*Note/)).toBeTruthy();
		expand();
		expect(noteField().value).toBe("Organic");
	});

	it("remembers a successful manual category selection", async () => {
		const { onAddItem, rememberCategoryPreference } = setup();
		enterName();
		expand();
		fireEvent.change(screen.getByRole("combobox"), {
			target: { value: "beverages" },
		});
		fireEvent.change(noteField(), { target: { value: "  Whole  " } });
		fireEvent.click(addButton());
		await waitFor(() =>
			expect(rememberCategoryPreference).toHaveBeenCalledExactlyOnceWith({
				name: "Milk",
				category: "beverages",
				wasManuallySelected: true,
			}),
		);
		expect(onAddItem).toHaveBeenCalledExactlyOnceWith({
			name: "Milk",
			quantity: 1,
			category: "beverages",
			note: "Whole",
			completed: false,
		});
	});

	it("allows returning to automatic category selection", () => {
		setup({
			suggestCategory: () => ({ category: "dairy", source: "preference" }),
		});
		enterName();
		expand();
		expect(screen.getByText("Remembered for this household")).toBeTruthy();
		const select = screen.getByRole("combobox");
		fireEvent.change(select, { target: { value: "produce" } });
		expect(screen.queryByText("Remembered for this household")).toBeNull();
		fireEvent.change(select, { target: { value: "" } });
		expect(screen.getByText("Remembered for this household")).toBeTruthy();
	});

	it("prevents repeat submissions and preserves new input entered while saving", async () => {
		const pending = deferred();
		const { onAddItem } = setup({ onAddItem: vi.fn(() => pending.promise) });
		enterName();
		fireEvent.click(addButton());
		expect(screen.getByRole("button", { name: "Adding item" }).disabled).toBe(
			true,
		);
		fireEvent.submit(nameField().form);
		enterName("Bread");
		await act(async () => pending.resolve(true));
		expect(onAddItem).toHaveBeenCalledTimes(1);
		expect(nameField().value).toBe("Bread");
		expect(addButton().disabled).toBe(false);
	});

	it("retains the draft on a rejected save and permits retry", async () => {
		const { onAddItem, rememberCategoryPreference } = setup({
			onAddItem: vi
				.fn()
				.mockResolvedValueOnce(false)
				.mockResolvedValueOnce(true),
		});
		enterName();
		expand();
		fireEvent.change(screen.getByRole("combobox"), {
			target: { value: "produce" },
		});
		fireEvent.click(addButton());
		await waitFor(() => expect(addButton().disabled).toBe(false));
		expect(nameField().value).toBe("Milk");
		expect(rememberCategoryPreference).not.toHaveBeenCalled();
		fireEvent.click(addButton());
		await waitFor(() => expect(nameField().value).toBe(""));
		expect(onAddItem).toHaveBeenCalledTimes(2);
	});

	it("logs unexpected save errors without losing the draft", async () => {
		const error = new Error("save failed");
		setup({ onAddItem: vi.fn().mockRejectedValue(error) });
		enterName();
		fireEvent.click(addButton());
		await waitFor(() => expect(addButton().disabled).toBe(false));
		expect(logError).toHaveBeenCalledWith("itemForm.submit", error);
		expect(nameField().value).toBe("Milk");
	});

	it("does not turn a successful save into a failure when preference storage rejects", async () => {
		const error = new Error("preference failed");
		setup({ rememberCategoryPreference: vi.fn().mockRejectedValue(error) });
		enterName();
		expand();
		fireEvent.change(screen.getByRole("combobox"), {
			target: { value: "produce" },
		});
		fireEvent.click(addButton());
		await waitFor(() =>
			expect(logError).toHaveBeenCalledWith("itemForm.rememberCategory", error),
		);
		expect(nameField().value).toBe("");
	});

	it("blocks submission when the parent disables the form", () => {
		const { onAddItem } = setup({ disabled: true });
		enterName();
		expand();
		expect(addButton().disabled).toBe(true);
		expect(screen.getByRole("group", { name: "Item details" }).disabled).toBe(
			true,
		);
		fireEvent.submit(nameField().form);
		expect(onAddItem).not.toHaveBeenCalled();
	});
});
