import { ITEM_LIMITS } from "@/app/constants/limits";
import { MinusIcon, PlusIcon } from "../atoms/icons";

export default function QuantityStepper({
	quantity,
	onDecrease,
	onIncrease,
	disabled = false,
	label = "Quantity",
	size = "md",
}) {
	const isCompact = size === "sm";

	const buttonSize = isCompact ? "btn-sm" : "btn-md";
	const iconSize = isCompact ? "size-3" : "size-4";

	return (
		<fieldset
			aria-label={label}
			className={`flex w-full min-w-0 items-stretch gap-1 ${
				isCompact ? "max-w-28" : "max-w-32"
			}`}
		>
			{onDecrease && (
				<button
					type="button"
					aria-label={`Decrease ${label.toLowerCase()}`}
					disabled={disabled || quantity <= ITEM_LIMITS.minQuantity}
					onClick={onDecrease}
					className={`btn btn-square btn-soft btn-accent shrink-0 ${buttonSize}`}
				>
					<MinusIcon size={iconSize} />
				</button>
			)}

			<span
				aria-live="polite"
				className="flex min-w-6 flex-1 items-center justify-center rounded-field border border-base-300 px-1 font-semibold tabular-nums"
			>
				{quantity}
			</span>

			{onIncrease && (
				<button
					type="button"
					aria-label={`Increase ${label.toLowerCase()}`}
					disabled={disabled || quantity >= ITEM_LIMITS.maxQuantity}
					onClick={onIncrease}
					className={`btn btn-square btn-soft btn-primary shrink-0 ${buttonSize}`}
				>
					<PlusIcon size={iconSize} />
				</button>
			)}
		</fieldset>
	);
}
