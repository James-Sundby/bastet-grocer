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
import ShoppingListManager from "@/app/components/organisms/shoppingListManager";
import { installDialogFixture } from "../helpers/dialogFixtures";

installDialogFixture();
const lists = [
	{ id: "a", title: "Weekly" },
	{ id: "b", title: "Costco" },
];
const button = (name) => screen.getByRole("button", { name });
const field = (name) => screen.getByRole("textbox", { name });
const change = (name, value) =>
	fireEvent.change(field(name), { target: { value } });
function deferred() {
	let resolve;
	const promise = new Promise((done) => {
		resolve = done;
	});
	return { promise, resolve };
}
function setup(overrides = {}) {
	const props = {
		lists,
		activeListId: "a",
		canManageLists: true,
		onSelectList: vi.fn(),
		onCreateList: vi.fn().mockResolvedValue({ id: "c", title: "New list" }),
		onRenameList: vi.fn().mockResolvedValue({ id: "a", title: "Renamed" }),
		onDeleteList: vi.fn().mockResolvedValue("b"),
		...overrides,
	};
	const view = render(<ShoppingListManager {...props} />, {
		reactStrictMode: true,
	});
	fireEvent.click(
		button(props.canManageLists ? "Manage Lists" : "Switch List"),
	);
	return { ...view, props, dialog: screen.getByRole("dialog") };
}

describe("ShoppingListManager", () => {
	it("opens with an accessible title and identifies the active list", () => {
		const { dialog } = setup();
		expect(dialog.open).toBe(true);
		expect(screen.getByRole("dialog", { name: "Manage Shopping Lists" })).toBe(
			dialog,
		);
		const active = button("Weekly, active shopping list");
		expect(active.getAttribute("aria-current")).toBe("true");
		expect(active.disabled).toBe(true);
	});
	it("switches lists and closes the dialog", () => {
		const { props, dialog } = setup();
		fireEvent.click(button("Switch to Costco"));
		expect(props.onSelectList).toHaveBeenCalledExactlyOnceWith("b");
		expect(dialog.open).toBe(false);
	});
	it("allows members to switch but not manage lists", () => {
		const { props } = setup({ canManageLists: false });
		expect(
			screen.getByRole("dialog", { name: "Select Shopping List" }),
		).toBeTruthy();
		expect(screen.queryByRole("textbox")).toBeNull();
		expect(
			screen.queryByRole("button", { name: /^Rename |^Delete / }),
		).toBeNull();
		fireEvent.click(button("Switch to Costco"));
		expect(props.onSelectList).toHaveBeenCalledExactlyOnceWith("b");
	});
	it("does not offer deletion for the final list", () => {
		setup({ lists: [lists[0]] });
		expect(screen.queryByRole("button", { name: "Delete Weekly" })).toBeNull();
		expect(button("Rename Weekly")).toBeTruthy();
	});
	it("rejects blank creation even when a submit event is dispatched", () => {
		const { props } = setup();
		change("Create a New List", "   ");
		expect(button("Create").disabled).toBe(true);
		fireEvent.submit(field("Create a New List").form);
		expect(props.onCreateList).not.toHaveBeenCalled();
	});
	it("trims a created title and closes on success", async () => {
		const { props, dialog } = setup();
		change("Create a New List", "  New list  ");
		fireEvent.click(button("Create"));
		await waitFor(() => expect(dialog.open).toBe(false));
		expect(props.onCreateList).toHaveBeenCalledExactlyOnceWith("New list");
	});
	it("blocks switching and dismissal while creation is pending, then preserves a failed draft", async () => {
		const pending = deferred();
		const { props, dialog } = setup({
			onCreateList: vi.fn(() => pending.promise),
		});
		change("Create a New List", "New list");
		fireEvent.click(button("Create"));
		expect(button("Creating list").disabled).toBe(true);
		expect(button("Switch to Costco").disabled).toBe(true);
		expect(button("Done").disabled).toBe(true);
		expect(button("Close list manager").disabled).toBe(true);
		const cancel = new Event("cancel", { cancelable: true });
		fireEvent(dialog, cancel);
		expect(cancel.defaultPrevented).toBe(true);
		fireEvent.submit(field("Create a New List").form);
		expect(props.onCreateList).toHaveBeenCalledTimes(1);
		await act(async () => pending.resolve(null));
		expect(dialog.open).toBe(true);
		expect(field("Create a New List").value).toBe("New list");
		expect(button("Create").disabled).toBe(false);
	});
	it("requires a changed title and cancels a rename without writing", () => {
		const { props } = setup();
		fireEvent.click(button("Rename Weekly"));
		expect(field("Rename Weekly").value).toBe("Weekly");
		change("Rename Weekly", " Weekly ");
		expect(button("Save").disabled).toBe(true);
		fireEvent.submit(field("Rename Weekly").form);
		fireEvent.click(button("Cancel"));
		expect(props.onRenameList).not.toHaveBeenCalled();
		expect(button("Rename Weekly")).toBeTruthy();
	});
	it("renames the intended list and leaves the manager open", async () => {
		const { props, dialog } = setup();
		fireEvent.click(button("Rename Weekly"));
		change("Rename Weekly", "  Renamed  ");
		fireEvent.click(button("Save"));
		await waitFor(() => expect(button("Rename Weekly")).toBeTruthy());
		expect(props.onRenameList).toHaveBeenCalledExactlyOnceWith("a", "Renamed");
		expect(dialog.open).toBe(true);
	});
	it("retains a failed rename draft and allows retry", async () => {
		const pending = deferred();
		setup({ onRenameList: vi.fn(() => pending.promise) });
		fireEvent.click(button("Rename Costco"));
		change("Rename Costco", "New Costco");
		fireEvent.click(button("Save"));
		expect(button("Renaming list").disabled).toBe(true);
		await act(async () => pending.resolve(null));
		expect(field("Rename Costco").value).toBe("New Costco");
		expect(button("Save").disabled).toBe(false);
	});
	it("shows destructive confirmation and cancels without deleting", () => {
		const { props, dialog } = setup();
		fireEvent.click(button("Delete Costco"));
		expect(screen.getByText("Delete Costco?")).toBeTruthy();
		expect(
			dialog.querySelector(".modal-box").classList.contains("border-error"),
		).toBe(true);
		fireEvent.click(button("Cancel"));
		expect(props.onDeleteList).not.toHaveBeenCalled();
		expect(
			dialog.querySelector(".modal-box").classList.contains("border-primary"),
		).toBe(true);
	});
	it("deletes an inactive list without closing the manager", async () => {
		const { props, dialog } = setup();
		fireEvent.click(button("Delete Costco"));
		fireEvent.click(button("Delete List"));
		await waitFor(() => expect(button("Delete Costco")).toBeTruthy());
		expect(props.onDeleteList).toHaveBeenCalledExactlyOnceWith("b");
		expect(dialog.open).toBe(true);
	});
	it("closes after successful deletion of the active list", async () => {
		const { props, dialog } = setup({
			onDeleteList: vi.fn().mockResolvedValue("a"),
		});
		fireEvent.click(button("Delete Weekly"));
		fireEvent.click(button("Delete List"));
		await waitFor(() => expect(dialog.open).toBe(false));
		expect(props.onDeleteList).toHaveBeenCalledExactlyOnceWith("a");
	});
	it("retains confirmation on failure and blocks repeated deletion while pending", async () => {
		const pending = deferred();
		const { props, dialog } = setup({
			onDeleteList: vi.fn(() => pending.promise),
		});
		fireEvent.click(button("Delete Costco"));
		fireEvent.click(button("Delete List"));
		expect(button("Deleting...").disabled).toBe(true);
		expect(button("Cancel").disabled).toBe(true);
		fireEvent.click(button("Deleting..."));
		expect(props.onDeleteList).toHaveBeenCalledTimes(1);
		await act(async () => pending.resolve(null));
		expect(dialog.open).toBe(true);
		expect(button("Delete List").disabled).toBe(false);
	});
});
