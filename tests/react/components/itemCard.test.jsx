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
import ItemCard from "@/app/components/molecules/itemCard";

const milk = {
	id: "milk",
	name: "Milk",
	quantity: 2,
	category: "dairy",
	note: "Whole",
	updatedAt: "2026-01-01T00:00:00Z",
};
function setup(overrides = {}) {
	const props = {
		...milk,
		onStatusChange: vi.fn(),
		onAdd: vi.fn(),
		onIncrement: vi.fn(),
		onDecrement: vi.fn(),
		onDelete: vi.fn(),
		onUpdate: vi.fn().mockResolvedValue(true),
		...overrides,
	};
	const view = render(
		<ul>
			<ItemCard {...props} />
		</ul>,
		{ reactStrictMode: true },
	);
	return {
		...view,
		...props,
		update: (next) =>
			view.rerender(
				<ul>
					<ItemCard {...props} {...next} />
				</ul>,
			),
	};
}
const button = (name) => screen.getByRole("button", { name });
const click = (name) => fireEvent.click(button(name));
const options = () => click("Open Milk options");
const edit = () => {
	options();
	click("Edit Milk");
};
const nameField = () => screen.getByRole("textbox", { name: "Item name" });

describe("ItemCard", () => {
	it("renders grocery details and reports a completion change", () => {
		const { onStatusChange } = setup();
		expect(screen.getByRole("heading", { name: "Milk" })).toBeTruthy();
		expect(screen.getByText("Dairy")).toBeTruthy();
		expect(screen.getByText("Whole")).toBeTruthy();
		const checkbox = screen.getByRole("checkbox", { name: "Milk, in cart" });
		expect(checkbox.checked).toBe(false);
		fireEvent.click(checkbox);
		expect(onStatusChange).toHaveBeenCalledExactlyOnceWith("milk", true);
	});

	it("reports removing a completed item from the cart", () => {
		const { onStatusChange } = setup({ completed: true });
		const checkbox = screen.getByRole("checkbox", { name: "Milk, in cart" });
		expect(checkbox.checked).toBe(true);
		fireEvent.click(checkbox);
		expect(onStatusChange).toHaveBeenCalledExactlyOnceWith("milk", false);
	});

	it("uses the full card as the completion control in Shopping Mode", () => {
		const { onStatusChange, update } = setup({ variant: "shopping" });
		expect(button("Milk, quantity 2").getAttribute("aria-pressed")).toBe(
			"false",
		);
		click("Milk, quantity 2");
		expect(onStatusChange).toHaveBeenCalledExactlyOnceWith("milk", true);
		update({ completed: true, pendingOperation: "status" });
		expect(button("Milk, quantity 2").getAttribute("aria-pressed")).toBe(
			"true",
		);
		expect(button("Milk, quantity 2").disabled).toBe(true);
	});

	it("sends a Quick Add to the active list without a completion toggle", () => {
		const { onAdd, onStatusChange } = setup({
			variant: "quick-add",
			targetListTitle: "Weekend",
		});
		expect(screen.queryByRole("checkbox")).toBeNull();
		click("Add Milk to Weekend");
		expect(onAdd).toHaveBeenCalledExactlyOnceWith({
			id: "milk",
			name: "Milk",
			quantity: 2,
			category: "dairy",
			note: "Whole",
		});
		expect(onStatusChange).not.toHaveBeenCalled();
	});

	it("shows pending send feedback and blocks conflicting Quick Add actions", () => {
		const { onAdd } = setup({ variant: "quick-add", pendingOperation: "send" });
		const send = button("Add Milk to shopping list");
		expect(send.textContent).toBe("Adding...");
		expect(send.getAttribute("aria-busy")).toBe("true");
		expect(send.disabled).toBe(true);
		expect(button("Open Milk options").disabled).toBe(true);
		fireEvent.click(send);
		expect(onAdd).not.toHaveBeenCalled();
	});

	it("disables the Quick Add action when no target callback exists", () => {
		setup({ variant: "quick-add", onAdd: undefined });
		expect(button("Add Milk to shopping list").disabled).toBe(true);
	});

	it("exposes quantity and deletion callbacks only through item options", () => {
		const { onIncrement, onDecrement, onDelete } = setup();
		expect(screen.queryByRole("button", { name: "Delete Milk" })).toBeNull();
		options();
		click("Increase quantity of milk");
		click("Decrease quantity of milk");
		click("Delete Milk");
		expect(onIncrement).toHaveBeenCalledExactlyOnceWith(
			{ id: "milk", name: "Milk" },
			1,
		);
		expect(onDecrement).toHaveBeenCalledExactlyOnceWith(
			{ id: "milk", name: "Milk" },
			-1,
		);
		expect(onDelete).toHaveBeenCalledExactlyOnceWith({
			id: "milk",
			name: "Milk",
		});
		click("Close Milk options");
		expect(screen.queryByRole("button", { name: "Delete Milk" })).toBeNull();
	});

	it.each([
		[1, "Decrease quantity of milk"],
		[99, "Increase quantity of milk"],
	])("disables out-of-range quantity changes at %s", (quantity, label) => {
		const { onIncrement, onDecrement } = setup({ quantity });
		options();
		expect(button(label).disabled).toBe(true);
		click(label);
		expect(onIncrement).not.toHaveBeenCalled();
		expect(onDecrement).not.toHaveBeenCalled();
	});

	it("omits unavailable management actions", () => {
		setup({ onDelete: undefined, onUpdate: undefined, onIncrement: undefined });
		options();
		expect(screen.queryByRole("button", { name: "Delete Milk" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Edit Milk" })).toBeNull();
		expect(
			screen.queryByRole("button", { name: "Increase quantity of milk" }),
		).toBeNull();
		expect(button("Decrease quantity of milk")).toBeTruthy();
	});

	it("uses the original edit timestamp after a background refresh", async () => {
		const { onUpdate, update } = setup();
		edit();
		fireEvent.change(nameField(), { target: { value: "  Cream  " } });
		update({ updatedAt: "2026-01-02T00:00:00Z" });
		click("Save");
		await waitFor(() =>
			expect(screen.queryByRole("button", { name: "Save" })).toBeNull(),
		);
		expect(onUpdate).toHaveBeenCalledExactlyOnceWith(
			"milk",
			{ name: "Cream", quantity: 2, category: "dairy", note: "Whole" },
			milk.updatedAt,
		);
	});

	it("retains the edit after a failed update and permits retry", async () => {
		const { onUpdate } = setup({
			onUpdate: vi
				.fn()
				.mockResolvedValueOnce(false)
				.mockResolvedValueOnce(true),
		});
		edit();
		fireEvent.change(nameField(), { target: { value: "Cream" } });
		click("Save");
		await waitFor(() => expect(button("Save").disabled).toBe(false));
		expect(nameField().value).toBe("Cream");
		click("Save");
		await waitFor(() =>
			expect(screen.queryByRole("button", { name: "Save" })).toBeNull(),
		);
		expect(onUpdate).toHaveBeenCalledTimes(2);
	});

	it("blocks editing and completion during a pending save", async () => {
		let resolve;
		const pending = new Promise((done) => {
			resolve = done;
		});
		const { onUpdate, onStatusChange } = setup({
			onUpdate: vi.fn(() => pending),
		});
		edit();
		click("Save");
		expect(button("Saving...").disabled).toBe(true);
		expect(nameField().disabled).toBe(true);
		expect(screen.getByRole("checkbox").disabled).toBe(true);
		fireEvent.submit(nameField().form);
		await act(async () => resolve(true));
		expect(onUpdate).toHaveBeenCalledTimes(1);
		expect(onStatusChange).not.toHaveBeenCalled();
	});

	it("rejects a blank edit and discards unsaved changes on cancel", () => {
		const { onUpdate } = setup();
		edit();
		fireEvent.change(nameField(), { target: { value: " " } });
		expect(button("Save").disabled).toBe(true);
		fireEvent.submit(nameField().form);
		click("Cancel");
		edit();
		expect(nameField().value).toBe("Milk");
		expect(onUpdate).not.toHaveBeenCalled();
	});
});
