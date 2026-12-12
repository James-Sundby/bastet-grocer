// @vitest-environment jsdom
import "../setup.js";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ItemCardList from "@/app/components/organisms/itemCardList";
import ItemTable from "@/app/components/organisms/itemTable";

const milk = {
	id: "milk",
	name: "Milk",
	category: "dairy",
	quantity: 2,
	completed: false,
	note: "Whole",
};
const apple = {
	id: "apple",
	name: "Apple",
	category: "produce",
	quantity: 5,
	completed: false,
};
const bread = {
	id: "bread",
	name: "Bread",
	category: "bakery",
	quantity: 1,
	completed: true,
};
const items = [apple, milk, bread];
const button = (name) => screen.getByRole("button", { name });
const click = (name) => fireEvent.click(button(name));
const cardNames = () =>
	screen
		.getAllByRole("heading", { level: 2 })
		.map((heading) => heading.textContent);
function tableSetup(overrides = {}) {
	const props = {
		title: "Shopping List",
		items,
		onSelectItem: vi.fn(),
		onChangeQuantity: vi.fn(),
		statusColumn: { getChecked: (item) => item.completed, onChange: vi.fn() },
		...overrides,
	};
	const view = render(<ItemTable {...props} />, { reactStrictMode: true });
	return {
		...view,
		...props,
		update: (next) => view.rerender(<ItemTable {...props} {...next} />),
	};
}
const tableNames = () =>
	screen
		.getAllByRole("row")
		.slice(1)
		.map(
			(row) =>
				within(row).getAllByRole("cell")[1].querySelector("button span")
					.textContent,
		);

describe("ItemCardList", () => {
	it("groups completed items last and sorts by department initially", () => {
		render(<ItemCardList items={items} />);
		expect(cardNames()).toEqual(["Milk", "Apple", "Bread"]);
		fireEvent.click(screen.getByRole("radio", { name: "Name" }));
		expect(cardNames()).toEqual(["Apple", "Milk", "Bread"]);
		expect(items.map((item) => item.id)).toEqual(["apple", "milk", "bread"]);
	});

	it("sorts Quick Adds without treating completion as a grouping field", () => {
		render(<ItemCardList items={items} variant="quick-add" />);
		expect(cardNames()).toEqual(["Bread", "Milk", "Apple"]);
		fireEvent.click(screen.getByRole("radio", { name: "Name" }));
		expect(cardNames()).toEqual(["Apple", "Bread", "Milk"]);
	});

	it("passes the active list title and item payload to Quick Add controls", () => {
		const onAdd = vi.fn();
		render(
			<ItemCardList
				items={[milk]}
				variant="quick-add"
				onAdd={onAdd}
				targetListTitle="Weekend"
			/>,
		);
		click("Add Milk to Weekend");
		expect(onAdd).toHaveBeenCalledExactlyOnceWith({
			id: "milk",
			name: "Milk",
			category: "dairy",
			quantity: 2,
			note: "Whole",
		});
	});

	it("keeps pending state scoped to the affected item", () => {
		const onAdd = vi.fn();
		render(
			<ItemCardList
				items={[milk, apple]}
				variant="quick-add"
				onAdd={onAdd}
				pendingOperationFor={(id) => (id === "milk" ? "send" : null)}
			/>,
		);
		expect(button("Add Milk to shopping list").disabled).toBe(true);
		expect(button("Add Apple to shopping list").disabled).toBe(false);
	});

	it.each([
		["list", "No items yet"],
		["quick-add", "No quick adds yet"],
	])("renders the appropriate empty state for %s", (variant, text) => {
		render(<ItemCardList items={[]} variant={variant} />);
		expect(screen.getByText(text)).toBeTruthy();
		expect(screen.queryByRole("listitem")).toBeNull();
	});
});

describe("ItemTable", () => {
	it("sorts by department by default and toggles name sort direction", () => {
		tableSetup();
		expect(tableNames()).toEqual(["Bread", "Milk", "Apple"]);
		click("Item");
		expect(tableNames()).toEqual(["Apple", "Bread", "Milk"]);
		expect(
			screen
				.getByRole("columnheader", { name: "Item" })
				.getAttribute("aria-sort"),
		).toBe("ascending");
		click("Item");
		expect(tableNames()).toEqual(["Milk", "Bread", "Apple"]);
		expect(
			screen
				.getByRole("columnheader", { name: "Item" })
				.getAttribute("aria-sort"),
		).toBe("descending");
	});

	it("sorts by quantity and completion status", () => {
		tableSetup();
		click("Qty");
		expect(tableNames()).toEqual(["Bread", "Milk", "Apple"]);
		click("Qty");
		expect(tableNames()).toEqual(["Apple", "Milk", "Bread"]);
		click("Status");
		expect(tableNames()).toEqual(["Apple", "Milk", "Bread"]);
		click("Status");
		expect(tableNames()).toEqual(["Bread", "Milk", "Apple"]);
	});

	it("reports item selection through both row name and edit controls", () => {
		const { onSelectItem, update } = tableSetup({ items: [milk] });
		click(/Milk.*Whole/);
		click("Edit Milk");
		update({ selectedItemId: "milk" });
		click("Close editor for Milk");
		expect(onSelectItem.mock.calls).toEqual([["milk"], ["milk"], ["milk"]]);
	});

	it("reports completion and quantity changes with the correct item", () => {
		const { onChangeQuantity, statusColumn } = tableSetup({ items: [milk] });
		fireEvent.click(screen.getByRole("checkbox", { name: "Toggle Milk" }));
		click("Increase milk quantity");
		click("Decrease milk quantity");
		expect(statusColumn.onChange).toHaveBeenCalledExactlyOnceWith("milk", true);
		expect(onChangeQuantity.mock.calls).toEqual([
			[milk, 1],
			[milk, -1],
		]);
	});

	it("disables only the pending row and exposes its busy state", () => {
		const { onSelectItem } = tableSetup({
			pendingOperationFor: (id) => (id === "milk" ? "edit" : null),
		});
		const row = screen.getByRole("row", { name: /Milk/ });
		expect(row.getAttribute("aria-busy")).toBe("true");
		expect(within(row).getByRole("checkbox").disabled).toBe(true);
		expect(button("Edit Milk").disabled).toBe(true);
		expect(button("Increase milk quantity").disabled).toBe(true);
		expect(button("Edit Apple").disabled).toBe(false);
		click("Edit Milk");
		expect(onSelectItem).not.toHaveBeenCalled();
	});

	it("renders a Quick Add action column without shopping status", () => {
		const onAdd = vi.fn();
		tableSetup({
			items: [milk],
			statusColumn: null,
			actionColumn: {
				label: "Add to List",
				render: (item) => (
					<button type="button" onClick={() => onAdd(item.id)}>
						Add {item.name}
					</button>
				),
			},
		});
		expect(screen.queryByRole("checkbox")).toBeNull();
		expect(
			screen.getByRole("columnheader", { name: "Add to List" }),
		).toBeTruthy();
		click("Add Milk");
		expect(onAdd).toHaveBeenCalledExactlyOnceWith("milk");
	});

	it("renders custom empty copy and header actions without a table", () => {
		tableSetup({
			items: [],
			emptyTitle: "No quick adds yet",
			emptyMessage: "Save your favourites",
			headerActions: <button type="button">Manage lists</button>,
		});
		expect(screen.getByText("No quick adds yet")).toBeTruthy();
		expect(screen.getByText("Save your favourites")).toBeTruthy();
		expect(button("Manage lists")).toBeTruthy();
		expect(screen.queryByRole("table")).toBeNull();
	});
});
