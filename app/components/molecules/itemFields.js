import { useId } from "react";
import { CATEGORIES, getCategory } from "@/app/constants/categories";

export function ItemCategoryField({ value, onChange, automaticCategory, suggestion, disabled = false }) {
	const helpId = useId();
	const allowsAutomatic = automaticCategory !== undefined;
	const showSuggestion = allowsAutomatic && value === null && suggestion && suggestion.source !== "fallback";

	return (
		<label className="flex min-w-0 flex-col gap-1">
			<span className="text-sm font-semibold">Category</span>
			<select
				value={value ?? ""}
				onChange={(event) => onChange(event.target.value || null)}
				className="select w-full min-w-0 text-base"
				disabled={disabled}
				required={!allowsAutomatic}
				aria-describedby={showSuggestion ? helpId : undefined}
			>
				{allowsAutomatic && (
					<option value="">Auto — {getCategory(automaticCategory).label}</option>
				)}
				{CATEGORIES.map((category) => (
					<option key={category.value} value={category.value}>{category.label}</option>
				))}
			</select>
			{showSuggestion && (
				<span id={helpId} className="text-xs font-medium text-primary">
					{suggestion.source === "preference"
						? "Remembered for this household"
						: "Suggested from the item name"}
				</span>
			)}
		</label>
	);
}

export function ItemNoteField({ value, onChange, rows = 2, disabled = false }) {
	return (
		<label className="flex w-full min-w-0 flex-col gap-1">
			<span className="flex items-center gap-2">
				<span className="text-sm font-semibold">Note</span>
				<span className="badge badge-sm badge-secondary">Optional</span>
			</span>
			<textarea
				value={value}
				onChange={(event) => onChange(event.target.value)}
				maxLength={120}
				rows={rows}
				className="textarea w-full min-w-0 text-base"
				placeholder="Brand, flavour, backup choice..."
				disabled={disabled}
			/>
		</label>
	);
}

export default function ItemFields({ draft, onChange, automaticCategory, suggestion, disabled = false, noteRows = 2 }) {
	return (
		<>
			<label className="flex w-full min-w-0 flex-col gap-1">
				<span className="text-sm font-semibold">Item name</span>
				<input
					type="text"
					maxLength={50}
					required
					value={draft.name}
					onChange={(event) => onChange("name", event.target.value)}
					className="input w-full min-w-0 text-base"
					placeholder="Milk, eggs, apples..."
					disabled={disabled}
				/>
			</label>
			<div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
				<label className="flex min-w-0 flex-col gap-1">
					<span className="text-sm font-semibold">Qty</span>
					<input
						type="number"
						min="1"
						max="99"
						step="1"
						required
						value={draft.quantity}
						onChange={(event) => {
							const value = event.target.valueAsNumber;
							onChange("quantity", Number.isNaN(value) ? "" : value);
						}}
						className="input w-full min-w-0 text-base"
						disabled={disabled}
					/>
				</label>
				<ItemCategoryField
					value={draft.categoryOverride}
					onChange={(value) => onChange("categoryOverride", value)}
					automaticCategory={automaticCategory}
					suggestion={suggestion}
					disabled={disabled}
				/>
			</div>
			<ItemNoteField value={draft.note} onChange={(value) => onChange("note", value)} rows={noteRows} disabled={disabled} />
		</>
	);
}
