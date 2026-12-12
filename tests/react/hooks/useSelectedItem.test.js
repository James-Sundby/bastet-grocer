// @vitest-environment jsdom
import "../setup.js";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useSelectedItem } from "@/app/_hooks/useSelectedItem";

const milk = { id: "milk", name: "Milk", quantity: 1 };
const bread = { id: "bread", name: "Bread", quantity: 2 };
const items = [milk, bread];

function setup(initialItems = items) {
	return renderHook(({ rows }) => useSelectedItem(rows), {
		initialProps: { rows: initialItems },
		reactStrictMode: true,
	});
}

describe("useSelectedItem", () => {
	it("starts with no selection", () => {
		const { result } = setup();
		expect(result.current.selectedItemId).toBeNull();
		expect(result.current.selectedItem).toBeNull();
	});

	it("selects an item and toggles it off on a second selection", () => {
		const { result } = setup();
		act(() => result.current.handleSelectItem("milk"));
		expect(result.current.selectedItemId).toBe("milk");
		expect(result.current.selectedItem).toEqual(milk);
		act(() => result.current.handleSelectItem("milk"));
		expect(result.current.selectedItemId).toBeNull();
		expect(result.current.selectedItem).toBeNull();
	});

	it("switches directly to another item", () => {
		const { result } = setup();
		act(() => result.current.handleSelectItem("milk"));
		act(() => result.current.handleSelectItem("bread"));
		expect(result.current.selectedItemId).toBe("bread");
		expect(result.current.selectedItem).toEqual(bread);
	});

	it("reads the latest row after a collection refresh", () => {
		const { result, rerender } = setup();
		act(() => result.current.handleSelectItem("milk"));
		const updated = { ...milk, quantity: 4 };
		rerender({ rows: [bread, updated] });
		expect(result.current.selectedItemId).toBe("milk");
		expect(result.current.selectedItem).toEqual(updated);
	});

	it("clears a deleted selection without restoring it on a later refresh", () => {
		const { result, rerender } = setup();
		act(() => result.current.handleSelectItem("milk"));
		rerender({ rows: [bread] });
		expect(result.current.selectedItemId).toBeNull();
		expect(result.current.selectedItem).toBeNull();
		rerender({ rows: items });
		expect(result.current.selectedItemId).toBeNull();
	});

	it("does not retain a selection for an unknown row", () => {
		const { result } = setup([]);
		act(() => result.current.handleSelectItem("missing"));
		expect(result.current.selectedItemId).toBeNull();
		expect(result.current.selectedItem).toBeNull();
	});

	it("clears the current selection when editing is cancelled", () => {
		const { result } = setup();
		act(() => result.current.handleSelectItem("milk"));
		act(() => result.current.handleCancelEdit());
		expect(result.current.selectedItemId).toBeNull();
		expect(result.current.selectedItem).toBeNull();
	});

	it("does not let an earlier edit completion clear a newer selection", () => {
		const { result } = setup();
		act(() => result.current.handleSelectItem("milk"));
		const finishEarlierEdit = result.current.handleCancelEdit;
		act(() => result.current.handleSelectItem("bread"));
		act(() => finishEarlierEdit());
		expect(result.current.selectedItemId).toBe("bread");
		expect(result.current.selectedItem).toEqual(bread);
	});

	it("does not let a cancellation captured without a selection clear a later item", () => {
		const { result } = setup();
		const cancelWithoutSelection = result.current.handleCancelEdit;
		act(() => result.current.handleSelectItem("milk"));
		act(() => cancelWithoutSelection());
		expect(result.current.selectedItemId).toBe("milk");
	});
});
