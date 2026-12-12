"use client";

import { useEffect, useState } from "react";

export function useSelectedItem(items) {
	const [selectedItemId, setSelectedItemId] = useState(null);
	const selectedItem = items.find((item) => item.id === selectedItemId) ?? null;

	const handleSelectItem = (itemId) => {
		setSelectedItemId((current) => (current === itemId ? null : itemId));
	};

	useEffect(() => {
		if (selectedItemId && !items.some((item) => item.id === selectedItemId)) {
			setSelectedItemId(null);
		}
	}, [selectedItemId, items]);

	// A completed save/delete must not clear a newer selection.
	const handleCancelEdit = () => {
		setSelectedItemId((current) =>
			current === selectedItem?.id ? null : current,
		);
	};

	return { selectedItemId, selectedItem, handleSelectItem, handleCancelEdit };
}
