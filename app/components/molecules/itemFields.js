import { useId } from "react";
import { CATEGORIES, getCategory } from "@/app/constants/categories";
import { ITEM_LIMITS } from "@/app/constants/limits";
import QuantityStepper from "./quantityStepper";

export function ItemCategoryField({
	value,
	onChange,
	automaticCategory,
	suggestion,
	disabled = false,
}) {
	const helpId = useId();
	const allowsAutomatic = automaticCategory !== undefined;
	const showSuggestion =
		allowsAutomatic &&
		value === null &&
		suggestion &&
		suggestion.source !== "fallback";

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
					<option value="">
						Auto — {getCategory(automaticCategory).label}
					</option>
				)}
				{CATEGORIES.map((category) => (
					<option key={category.value} value={category.value}>
						{category.label}
					</option>
				))}
			</select>
			{showSuggestion && (
				<span id={helpId} className="text-xs font-medium text-base-content/75">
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
				<span className="badge badge-sm badge-soft badge-neutral">
					Optional
				</span>
			</span>
			<textarea
				value={value}
				onChange={(event) => onChange(event.target.value)}
				maxLength={ITEM_LIMITS.noteMaxLength}
				rows={rows}
				className="textarea w-full min-w-0 resize-y text-base"
				placeholder="Brand, flavour, backup choice..."
				disabled={disabled}
			/>
		</label>
	);
}

export default function ItemFields({
	draft,
	onChange,
	automaticCategory,
	suggestion,
	disabled = false,
	noteRows = 2,
	quantityStepper = false,
}) {
	return (
		<>
			<label className="flex w-full min-w-0 flex-col gap-1">
				<span className="text-sm font-semibold">Item name</span>
				<input
					type="text"
					maxLength={ITEM_LIMITS.nameMaxLength}
					required
					value={draft.name}
					onChange={(event) => onChange("name", event.target.value)}
					className="input w-full min-w-0 text-base"
					placeholder="Milk, eggs, apples..."
					disabled={disabled}
				/>
			</label>
			<div
				className={`grid min-w-0 items-start gap-3 ${quantityStepper ? "grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))]" : "grid-cols-1 xl:grid-cols-[5rem_minmax(0,1fr)]"}`}
			>
				{quantityStepper ? (
					<div className="flex min-w-0 flex-col gap-1">
						<span className="text-sm font-semibold">Quantity</span>
						<QuantityStepper
							quantity={draft.quantity}
							onDecrease={() =>
								onChange("quantity", Math.max(1, draft.quantity - 1))
							}
							onIncrease={() =>
								onChange("quantity", Math.min(99, draft.quantity + 1))
							}
							disabled={disabled}
						/>
					</div>
				) : (
					<label className="flex min-w-0 flex-col gap-1">
						<span className="text-sm font-semibold">Quantity</span>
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
							className="input w-full min-w-0 text-base tabular-nums"
							disabled={disabled}
						/>
					</label>
				)}
				<ItemCategoryField
					value={draft.categoryOverride}
					onChange={(value) => onChange("categoryOverride", value)}
					automaticCategory={automaticCategory}
					suggestion={suggestion}
					disabled={disabled}
				/>
			</div>
			<ItemNoteField
				value={draft.note}
				onChange={(value) => onChange("note", value)}
				rows={noteRows}
				disabled={disabled}
			/>
		</>
	);
}
