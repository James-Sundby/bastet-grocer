"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ClearCompletedButton from "@/app/components/atoms/clearCompletedButton";
import DeleteAllButton from "@/app/components/atoms/deleteAllButton";
import ItemSidebar from "@/app/components/organisms/itemSidebar";
import ItemTable from "@/app/components/organisms/itemTable";
import ListManager from "@/app/components/organisms/shoppingListManager";

const editorCopy = {
	addTitle: "Add Item",
	addDescription: "Add something to the current shopping list.",
	addSubmitLabel: "Add Item",
	addSavingLabel: "Adding...",

	editTitle: "Edit Item",
	editDescription: "Update this grocery item.",
	editSubmitLabel: "Save",
	editSavingLabel: "Saving...",

	deleteTitle: "Delete Item",
	deleteLabel: "Delete Item",
	deletingLabel: "Deleting...",
};

export default function DesktopShoppingListView({
	activeList,
	activeListId,
	listManagerProps,
	shoppingList,
	suggestCategory,
	rememberCategoryPreference,
	onRequestClearCompleted,
	onRequestDeleteAll,
	canDeleteItems = false,
}) {
	const [selectedItemId, setSelectedItemId] = useState(null);

	const selectedItem =
		shoppingList.items.find((item) => item.id === selectedItemId) ?? null;

	const handleSelectItem = (itemId) => {
		setSelectedItemId((currentItemId) =>
			currentItemId === itemId ? null : itemId,
		);
	};

	useEffect(() => {
		if (
			selectedItemId &&
			!shoppingList.items.some((item) => item.id === selectedItemId)
		) {
			setSelectedItemId(null);
		}
	}, [selectedItemId, shoppingList.items]);

	const sidebarFooter = (
		<div className="grid gap-2">
			<Link
				href={activeListId ? `/quick-add?list=${activeListId}` : "/quick-add"}
				className="btn btn-soft btn-neutral h-auto min-h-10 w-full px-3 py-2 whitespace-normal"
			>
				Go to Quick Adds
			</Link>

			{(listManagerProps.canManageLists ||
				listManagerProps.lists.length > 1) && (
				<ListManager {...listManagerProps} />
			)}
		</div>
	);

	const headerActions =
		canDeleteItems && shoppingList.items.length > 0 ? (
			<div className="flex flex-wrap items-center gap-2">
				{shoppingList.completedCount > 0 && (
					<ClearCompletedButton
						disabled={shoppingList.hasPendingOperations}
						compact
						count={shoppingList.completedCount}
						onClearCompleted={onRequestClearCompleted}
					/>
				)}

				{shoppingList.items.length > 1 && (
					<DeleteAllButton
						compact
						disabled={shoppingList.hasPendingOperations}
						onDeleteAll={onRequestDeleteAll}
					/>
				)}
			</div>
		) : null;

	return (
		<div className="grid h-full min-h-0 min-w-0 grid-cols-[17rem_minmax(0,1fr)] overflow-hidden rounded-box border border-base-300 bg-base-100 xl:grid-cols-[20rem_minmax(0,1fr)]">
			<ItemSidebar
				selectedItem={selectedItem}
				disabled={
					selectedItem
						? Boolean(shoppingList.pendingOperationFor(selectedItem.id))
						: shoppingList.hasPendingOperations
				}
				copy={editorCopy}
				onAddItem={(item) =>
					shoppingList.handleAddItem({
						...item,
						completed: false,
					})
				}
				onUpdateItem={shoppingList.handleUpdateItem}
				onDeleteItem={
					canDeleteItems ? shoppingList.handleRemoveItem : undefined
				}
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
				title={activeList?.title ?? "Shopping List"}
				description={
					<>
						{shoppingList.items.length} item
						{shoppingList.items.length === 1 ? "" : "s"}
						{shoppingList.completedCount > 0 &&
							` · ${shoppingList.completedCount} checked`}
					</>
				}
				items={shoppingList.items}
				pendingOperationFor={shoppingList.pendingOperationFor}
				selectedItemId={selectedItemId}
				onSelectItem={handleSelectItem}
				onChangeQuantity={shoppingList.handleChangeQuantity}
				statusColumn={{
					label: "Status",
					getChecked: (item) => item.completed,
					onChange: shoppingList.handleItemStatusChange,
					getAriaLabel: (item) => `Mark ${item.name} as checked`,
				}}
				headerActions={headerActions}
				emptyTitle="No items yet"
				emptyMessage="Add your first grocery item using the panel on the left."
			/>
		</div>
	);
}
