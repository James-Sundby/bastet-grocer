"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ItemSidebar from "@/app/components/organisms/itemSidebar";
import ItemTable from "@/app/components/organisms/itemTable";

const editorCopy = {
	addTitle: "Create Quick Add",
	addDescription: "Save something you buy regularly.",
	addSubmitLabel: "Save Quick Add",
	addSavingLabel: "Saving...",

	editTitle: "Edit Quick Add",
	editDescription: "Update this saved grocery item.",
	editSubmitLabel: "Save",
	editSavingLabel: "Saving...",

	deleteTitle: "Delete Quick Add",
	deleteLabel: "Delete Quick Add",
	deletingLabel: "Deleting...",
};

export default function DesktopQuickAddView({
	activeList,
	activeListId,
	quickAdds,
	suggestCategory,
	rememberCategoryPreference,
}) {
	const [selectedItemId, setSelectedItemId] = useState(null);

	const selectedItem =
		quickAdds.items.find((item) => item.id === selectedItemId) ?? null;

	const handleSelectItem = (itemId) => {
		setSelectedItemId((currentItemId) =>
			currentItemId === itemId ? null : itemId,
		);
	};

	useEffect(() => {
		if (
			selectedItemId &&
			!quickAdds.items.some((item) => item.id === selectedItemId)
		) {
			setSelectedItemId(null);
		}
	}, [selectedItemId, quickAdds.items]);

	const sidebarFooter = (
		<div className="flex flex-col gap-3">
			<div className="flex flex-col gap-1">
				<p className="text-sm font-semibold text-base-content/70">
					Adding to shopping list
				</p>

				<p className="wrap-break-word text-xl font-bold leading-tight">
					{activeList?.title ?? "No list selected"}
				</p>
			</div>
			<Link
				href={
					activeListId
						? `/shopping-list?list=${activeListId}`
						: "/shopping-list"
				}
				className="btn btn-soft btn-neutral h-auto min-h-10 w-full px-3 py-2 whitespace-normal"
			>
				Go to Shopping List
			</Link>
		</div>
	);

	return (
		<div className="grid h-full min-h-0 min-w-0 grid-cols-[17rem_minmax(0,1fr)] overflow-hidden rounded-box border border-base-300 bg-base-100 xl:grid-cols-[20rem_minmax(0,1fr)]">
			<ItemSidebar
				selectedItem={selectedItem}
				disabled={
					selectedItem
						? Boolean(quickAdds.pendingOperationFor(selectedItem.id))
						: quickAdds.hasPendingOperations
				}
				copy={editorCopy}
				onAddItem={quickAdds.handleAddItem}
				onUpdateItem={quickAdds.handleUpdateQuickAddItem}
				onDeleteItem={quickAdds.handleRemoveItem}
				onCancelEdit={() =>
					setSelectedItemId((current) =>
						current === selectedItem?.id ? null : current,
					)
				}
				suggestCategory={suggestCategory}
				rememberCategoryPreference={rememberCategoryPreference}
				footer={sidebarFooter}
			/>

			<ItemTable
				title="Quick Adds"
				description={
					<>
						{quickAdds.items.length} saved item
						{quickAdds.items.length === 1 ? "" : "s"}
						<p className="mt-3 text-sm font-semibold text-base-content/70">
							Adding to shopping list
						</p>
						<p className="wrap-break-word text-xl font-bold text-base-content">
							{activeList?.title ?? "No list selected"}
						</p>
					</>
				}
				items={quickAdds.items}
				pendingOperationFor={quickAdds.pendingOperationFor}
				selectedItemId={selectedItemId}
				onSelectItem={handleSelectItem}
				onChangeQuantity={quickAdds.handleChangeQuantity}
				actionColumn={{
					label: "Add to List",
					widthClass: "w-32",
					render: (item) => {
						const pendingOperation = quickAdds.pendingOperationFor(item.id);
						const isAdding = pendingOperation === "send";

						return (
							<button
								type="button"
								className="btn btn-primary btn-sm w-full"
								onClick={() => quickAdds.handleAddToShoppingList(item)}
								disabled={Boolean(pendingOperation) || !activeListId}
								aria-busy={isAdding}
								aria-label={`Add ${item.name} to ${
									activeList?.title ?? "shopping list"
								}`}
							>
								{isAdding ? "Adding..." : "Add to List"}
							</button>
						);
					},
				}}
				emptyTitle="No Quick Adds yet"
				emptyMessage="Save your first frequently purchased item using the panel on the left."
			/>
		</div>
	);
}
