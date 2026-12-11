"use client";

import ItemList from "@/app/components/organisms/itemCardList";
import QuickAddHeader from "@/app/components/organisms/quickAddHeader";
import MobileAddItemModal from "@/app/components/organisms/rapidItemModal";

export default function MobileQuickAddView({
	activeList,
	activeListId,
	quickAdds,
	suggestCategory,
	rememberCategoryPreference,
	toasts,
}) {
	return (
		<div className="flex flex-col gap-4">
			<QuickAddHeader activeListId={activeListId} activeList={activeList} />

			<MobileAddItemModal
				onAddItem={quickAdds.handleAddItem}
				disabled={quickAdds.hasPendingOperations}
				isQuickAdd
				suggestCategory={suggestCategory}
				rememberCategoryPreference={rememberCategoryPreference}
				toasts={toasts}
			/>

			<ItemList
				items={quickAdds.items}
				pendingOperationFor={quickAdds.pendingOperationFor}
				variant="quick-add"
				onDelete={quickAdds.handleRemoveItem}
				onAdd={activeListId ? quickAdds.handleAddToShoppingList : undefined}
				targetListTitle={activeList?.title}
				onIncrement={quickAdds.handleChangeQuantity}
				onDecrement={quickAdds.handleChangeQuantity}
				onUpdate={quickAdds.handleUpdateQuickAddItem}
			/>
		</div>
	);
}
