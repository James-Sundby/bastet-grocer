// @vitest-environment jsdom
import "../setup.js";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ClearCompletedButton from "@/app/components/atoms/clearCompletedButton";
import DeleteAllButton from "@/app/components/atoms/deleteAllButton";
import ConfirmationModal from "@/app/components/molecules/confirmationModal";
import RapidItemModal from "@/app/components/organisms/rapidItemModal";
import { installDialogFixture } from "../helpers/dialogFixtures";

installDialogFixture();
const button = (name) => screen.getByRole("button", { name });
function confirmation(overrides = {}) {
	const props = {
		isOpen: true,
		title: "Delete all items?",
		message: "This cannot be undone.",
		onConfirm: vi.fn(),
		onClose: vi.fn(),
		...overrides,
	};
	return { ...render(<ConfirmationModal {...props} />), props };
}

describe("ConfirmationModal", () => {
	it("reflects controlled open and closed state", () => {
		const { props, rerender, container } = confirmation({ isOpen: false });
		const dialog = container.querySelector("dialog");
		expect(dialog.open).toBe(false);
		rerender(<ConfirmationModal {...props} isOpen />);
		expect(screen.getByRole("dialog", { name: props.title })).toBe(dialog);
		expect(
			document.getElementById(dialog.getAttribute("aria-describedby"))
				.textContent,
		).toBe(props.message);
		rerender(<ConfirmationModal {...props} />);
		expect(dialog.open).toBe(false);
	});
	it("invokes only confirmation when the confirm button is clicked", () => {
		const { props } = confirmation({ confirmLabel: "Delete" });
		fireEvent.click(button("Delete"));
		expect(props.onConfirm).toHaveBeenCalledTimes(1);
		expect(props.onClose).not.toHaveBeenCalled();
	});
	it("routes cancel, backdrop and Escape cancellation to the close callback", () => {
		const { props } = confirmation();
		fireEvent.click(button("Cancel"));
		fireEvent.click(button("Close confirmation"));
		const cancel = new Event("cancel", { cancelable: true });
		fireEvent(screen.getByRole("dialog"), cancel);
		expect(cancel.defaultPrevented).toBe(true);
		expect(props.onClose).toHaveBeenCalledTimes(3);
		expect(props.onConfirm).not.toHaveBeenCalled();
	});
	it("disables confirmation and all dismissals while working", () => {
		const { props } = confirmation({ isLoading: true });
		for (const name of ["Working...", "Cancel", "Close confirmation"]) {
			expect(button(name).disabled).toBe(true);
			fireEvent.click(button(name));
		}
		const cancel = new Event("cancel", { cancelable: true });
		fireEvent(screen.getByRole("dialog"), cancel);
		expect(cancel.defaultPrevented).toBe(true);
		expect(props.onClose).not.toHaveBeenCalled();
		expect(props.onConfirm).not.toHaveBeenCalled();
	});
	it.each([
		["error", "border-error", "btn-error", "bg-error"],
		["primary", "border-primary", "btn-primary", "bg-primary"],
	])(
		"uses the %s variant and displays inline feedback",
		(variant, border, action, header) => {
			confirmation({
				variant,
				toasts: [
					{
						id: "notice",
						type: "warning",
						title: "Check this",
						message: "Try again",
					},
				],
			});
			const dialog = screen.getByRole("dialog");
			expect(
				dialog.querySelector(".modal-box").classList.contains(border),
			).toBe(true);
			expect(dialog.querySelector("header").classList.contains(header)).toBe(
				true,
			);
			expect(button("Confirm").classList.contains(action)).toBe(true);
			expect(
				screen
					.getByRole("alert")
					.closest("[data-toast-placement]")
					.getAttribute("data-toast-placement"),
			).toBe("inline");
		},
	);
});

describe("RapidItemModal", () => {
	it("opens the shopping form and focuses the item name", () => {
		render(<RapidItemModal onAddItem={vi.fn()} />);
		fireEvent.click(button("Add Items"));
		expect(
			screen.getByRole("dialog", { name: "Adding Items to Shopping List" })
				.open,
		).toBe(true);
		expect(document.activeElement).toBe(
			screen.getByRole("textbox", { name: "Item name" }),
		);
	});
	it("opens the Quick Add variant and submits without a completion field", async () => {
		const onAddItem = vi.fn().mockResolvedValue(true);
		render(
			<RapidItemModal
				isQuickAdd
				onAddItem={onAddItem}
				suggestCategory={() => ({ category: "dairy", source: "keyword" })}
			/>,
		);
		fireEvent.click(button("Create Quick Add"));
		const dialog = screen.getByRole("dialog", { name: "Creating Quick Adds" });
		expect(
			screen.getByText(/This does not add them to your shopping list/),
		).toBeTruthy();
		const name = screen.getByRole("textbox", { name: "Item name" });
		fireEvent.change(name, { target: { value: "Milk" } });
		fireEvent.click(button("Save Quick Add"));
		await waitFor(() => expect(name.value).toBe(""));
		expect(onAddItem).toHaveBeenCalledExactlyOnceWith({
			name: "Milk",
			quantity: 1,
			category: "dairy",
			note: "",
		});
		expect(dialog.open).toBe(true);
	});
	it("does not open when disabled", () => {
		const { container } = render(
			<RapidItemModal disabled onAddItem={vi.fn()} />,
		);
		expect(button("Add Items").disabled).toBe(true);
		fireEvent.click(button("Add Items"));
		expect(container.querySelector("dialog").open).toBe(false);
	});
});

describe("Bulk action buttons", () => {
	it("uses singular and plural labels and invokes the clear callback", () => {
		const onClearCompleted = vi.fn();
		const { rerender } = render(
			<ClearCompletedButton count={1} onClearCompleted={onClearCompleted} />,
		);
		fireEvent.click(button("Remove 1 Checked Item"));
		expect(onClearCompleted).toHaveBeenCalledTimes(1);
		rerender(
			<ClearCompletedButton
				count={2}
				compact
				disabled
				onClearCompleted={onClearCompleted}
			/>,
		);
		const clear = button("Remove 2 Checked Items");
		expect(clear.disabled).toBe(true);
		expect(clear.classList.contains("btn-sm")).toBe(true);
		fireEvent.click(clear);
		expect(onClearCompleted).toHaveBeenCalledTimes(1);
	});
	it("invokes delete all only when enabled", () => {
		const onDeleteAll = vi.fn();
		const { rerender } = render(<DeleteAllButton onDeleteAll={onDeleteAll} />);
		fireEvent.click(button("Delete All"));
		expect(onDeleteAll).toHaveBeenCalledTimes(1);
		rerender(<DeleteAllButton compact disabled onDeleteAll={onDeleteAll} />);
		const remove = button("Delete All");
		expect(remove.disabled).toBe(true);
		expect(remove.classList.contains("btn-sm")).toBe(true);
		fireEvent.click(remove);
		expect(onDeleteAll).toHaveBeenCalledTimes(1);
	});
});
