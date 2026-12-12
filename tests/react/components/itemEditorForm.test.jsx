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
import ItemEditorForm from "@/app/components/molecules/itemEditorForm";
import ItemSidebar from "@/app/components/organisms/itemSidebar";

const milk = {
	id: "milk",
	name: "Milk",
	quantity: 2,
	category: "dairy",
	note: "Whole",
	updatedAt: "2026-01-01T00:00:00Z",
};
const copy = {
	addTitle: "Add grocery",
	addDescription: "Create an item",
	addSubmitLabel: "Add item",
	addSavingLabel: "Adding...",
	editTitle: "Edit grocery",
	editDescription: "Change item details",
	editSubmitLabel: "Save changes",
	editSavingLabel: "Saving...",
	deleteTitle: "Remove item",
	deletingLabel: "Deleting...",
};
function setup(overrides = {}) {
	const props = {
		copy,
		onAddItem: vi.fn().mockResolvedValue(true),
		onUpdateItem: vi.fn().mockResolvedValue(true),
		onDeleteItem: vi.fn().mockResolvedValue(true),
		onCancelEdit: vi.fn(),
		...overrides,
	};
	return {
		...render(<ItemEditorForm {...props} />, { reactStrictMode: true }),
		...props,
	};
}
const nameField = () => screen.getByRole("textbox", { name: "Item name" });
const quantityField = () =>
	screen.getByRole("spinbutton", { name: "Quantity" });
const change = (field, value) => fireEvent.change(field, { target: { value } });
const button = (name) => screen.getByRole("button", { name });

describe("ItemEditorForm and sidebar", () => {
	it("creates an item with normalized values and a default category", async () => {
		const { onAddItem } = setup();
		change(nameField(), "  Bread  ");
		change(quantityField(), "3");
		fireEvent.click(button("Add item"));
		await waitFor(() => expect(nameField().value).toBe(""));
		expect(onAddItem).toHaveBeenCalledExactlyOnceWith({
			name: "Bread",
			quantity: 3,
			category: "other",
			note: "",
		});
	});

	it.each(["", "0", "100", "1.5", "1e1"])(
		"blocks invalid quantity %s",
		(value) => {
			const { onAddItem } = setup();
			change(nameField(), "Milk");
			change(quantityField(), value);
			expect(button("Add item").disabled).toBe(true);
			fireEvent.submit(nameField().form);
			expect(onAddItem).not.toHaveBeenCalled();
		},
	);

	it("initializes edit fields and submits with the original version timestamp", async () => {
		const { onUpdateItem, onCancelEdit, onAddItem } = setup({ item: milk });
		expect(nameField().value).toBe("Milk");
		expect(quantityField().value).toBe("2");
		expect(screen.getByRole("combobox").value).toBe("dairy");
		expect(screen.getByRole("textbox", { name: /note/i }).value).toBe("Whole");
		change(nameField(), "  Oat milk  ");
		change(screen.getByRole("combobox"), "beverages");
		fireEvent.click(button("Save changes"));
		await waitFor(() => expect(onCancelEdit).toHaveBeenCalledTimes(1));
		expect(onUpdateItem).toHaveBeenCalledExactlyOnceWith(
			"milk",
			{ name: "Oat milk", quantity: 2, category: "beverages", note: "Whole" },
			milk.updatedAt,
		);
		expect(onAddItem).not.toHaveBeenCalled();
	});

	it("keeps the editor open after a failed save", async () => {
		const { onCancelEdit } = setup({
			item: milk,
			onUpdateItem: vi.fn().mockResolvedValue(false),
		});
		change(nameField(), "Cream");
		fireEvent.click(button("Save changes"));
		await waitFor(() => expect(button("Save changes").disabled).toBe(false));
		expect(onCancelEdit).not.toHaveBeenCalled();
		expect(nameField().value).toBe("Cream");
	});

	it("disables editing and deletion during a pending save", async () => {
		let resolve;
		const pending = new Promise((done) => {
			resolve = done;
		});
		const { onUpdateItem, onCancelEdit, onDeleteItem } = setup({
			item: milk,
			onUpdateItem: vi.fn(() => pending),
		});
		fireEvent.click(button("Save changes"));
		expect(button("Saving...").disabled).toBe(true);
		expect(nameField().disabled).toBe(true);
		expect(button("Cancel").disabled).toBe(true);
		expect(button("Delete Milk").disabled).toBe(true);
		fireEvent.submit(nameField().form);
		fireEvent.click(button("Delete Milk"));
		await act(async () => resolve(true));
		expect(onUpdateItem).toHaveBeenCalledTimes(1);
		expect(onDeleteItem).not.toHaveBeenCalled();
		expect(onCancelEdit).toHaveBeenCalledTimes(1);
	});

	it("cancels editing without writing", () => {
		const { onCancelEdit, onUpdateItem } = setup({ item: milk });
		fireEvent.click(button("Cancel"));
		expect(onCancelEdit).toHaveBeenCalledTimes(1);
		expect(onUpdateItem).not.toHaveBeenCalled();
	});

	it.each([true, false])(
		"handles deletion result %s and clears the pending state",
		async (succeeded) => {
			let resolve;
			const pending = new Promise((done) => {
				resolve = done;
			});
			const { onDeleteItem, onCancelEdit } = setup({
				item: milk,
				onDeleteItem: vi.fn(() => pending),
			});
			fireEvent.click(button("Delete Milk"));
			expect(button("Deleting...").disabled).toBe(true);
			expect(button("Save changes").disabled).toBe(true);
			await act(async () => resolve(succeeded));
			expect(onDeleteItem).toHaveBeenCalledExactlyOnceWith({
				id: "milk",
				name: "Milk",
			});
			expect(onCancelEdit).toHaveBeenCalledTimes(succeeded ? 1 : 0);
			expect(button("Delete Milk").disabled).toBe(false);
		},
	);

	it("omits delete controls when deletion is unavailable", () => {
		setup({ item: milk, onDeleteItem: undefined });
		expect(screen.queryByRole("button", { name: "Delete Milk" })).toBeNull();
	});

	it("resets the sidebar draft when switching selected items", () => {
		const props = {
			copy,
			onAddItem: vi.fn(),
			onUpdateItem: vi.fn(),
			onCancelEdit: vi.fn(),
		};
		const { rerender } = render(<ItemSidebar {...props} selectedItem={milk} />);
		change(nameField(), "Unsaved name");
		rerender(
			<ItemSidebar
				{...props}
				selectedItem={{ ...milk, id: "bread", name: "Bread" }}
			/>,
		);
		expect(nameField().value).toBe("Bread");
		rerender(<ItemSidebar {...props} selectedItem={null} />);
		expect(nameField().value).toBe("");
	});
});
