"use client";

import { useState } from "react";
import ClearCompletedButton from "@/app/components/atoms/clearCompletedButton";
import DeleteAllButton from "@/app/components/atoms/deleteAllButton";
import ItemList from "@/app/components/organisms/itemCardList";
import MobileAddItemModal from "@/app/components/organisms/rapidItemModal";
import ShoppingListHeader from "@/app/components/organisms/shoppingListHeader";
import ListManager from "@/app/components/organisms/shoppingListManager";

export default function MobileShoppingListView({
	activeList,
	activeListId,
	listManagerProps,
	shoppingList,
	suggestCategory,
	rememberCategoryPreference,
	onRequestClearCompleted,
	onRequestDeleteAll,
	canDeleteItems = false,
	toasts,
}) {
	const [isShoppingMode, setIsShoppingMode] = useState(false);

	const handleSelectList = (listId) => {
		setIsShoppingMode(false);
		listManagerProps.onSelectList(listId);
	};

	const showListManager =
		listManagerProps.canManageLists || listManagerProps.lists.length > 1;

	const listManager =
		!isShoppingMode && showListManager ? (
			<ListManager {...listManagerProps} onSelectList={handleSelectList} />
		) : null;

	return (
		<div className="flex flex-col gap-4">
			<ShoppingListHeader
				activeList={activeList}
				activeListId={activeListId}
				isShoppingMode={isShoppingMode}
				remainingCount={shoppingList.remainingCount}
				completedCount={shoppingList.completedCount}
				onToggleShoppingMode={() => setIsShoppingMode((current) => !current)}
				listManager={listManager}
			/>

			{!isShoppingMode && (
				<MobileAddItemModal
					key={activeListId}
					onAddItem={shoppingList.handleAddItem}
					disabled={shoppingList.hasPendingOperations}
					suggestCategory={suggestCategory}
					rememberCategoryPreference={rememberCategoryPreference}
					toasts={toasts}
				/>
			)}

			<ItemList
				items={shoppingList.items}
				pendingOperationFor={shoppingList.pendingOperationFor}
				variant={isShoppingMode ? "shopping" : "list"}
				onDelete={canDeleteItems ? shoppingList.handleRemoveItem : undefined}
				onStatusChange={shoppingList.handleItemStatusChange}
				onIncrement={shoppingList.handleChangeQuantity}
				onDecrement={shoppingList.handleChangeQuantity}
				onUpdate={shoppingList.handleUpdateItem}
			/>

			{canDeleteItems && shoppingList.showActionGroup && (
				<div className="w-full border-t border-base-300 pt-4">
					{shoppingList.hasCompletedItems ? (
						<div className="grid grid-cols-2 gap-2">
							<ClearCompletedButton
								disabled={shoppingList.hasPendingOperations}
								onClearCompleted={onRequestClearCompleted}
								count={shoppingList.completedCount}
							/>

							<DeleteAllButton
								disabled={shoppingList.hasPendingOperations}
								onDeleteAll={onRequestDeleteAll}
							/>
						</div>
					) : (
						<DeleteAllButton
							disabled={shoppingList.hasPendingOperations}
							onDeleteAll={onRequestDeleteAll}
						/>
					)}
				</div>
			)}
		</div>
	);
}
