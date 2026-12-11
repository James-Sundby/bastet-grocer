"use client";

import ItemEditorForm from "../molecules/itemEditorForm";

export default function ItemSidebar({
	selectedItem,
	disabled = false,
	copy,
	onAddItem,
	onUpdateItem,
	onDeleteItem,
	onCancelEdit,
	suggestCategory,
	rememberCategoryPreference,
	footer,
}) {
	return (
		<aside className="min-h-0 min-w-0 overflow-y-auto border-r border-base-300 bg-base-100">
			<div className="flex min-h-full flex-col gap-6 p-4 xl:p-6">
				<ItemEditorForm
					key={selectedItem?.id ?? "new"}
					item={selectedItem}
					disabled={disabled}
					copy={copy}
					onAddItem={onAddItem}
					onUpdateItem={onUpdateItem}
					onDeleteItem={onDeleteItem}
					onCancelEdit={onCancelEdit}
					suggestCategory={suggestCategory}
					rememberCategoryPreference={rememberCategoryPreference}
				/>

				{footer && (
					<div className="mt-auto border-t border-base-300 pt-4">{footer}</div>
				)}
			</div>
		</aside>
	);
}
