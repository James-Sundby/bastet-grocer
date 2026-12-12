import { afterEach, beforeEach } from "vitest";

// Model only the dialog lifecycle used by these components. Native focus trapping,
// Escape defaults and method="dialog" submission require a real browser.
export function installDialogFixture() {
	const original = new Map();
	beforeEach(() => {
		const prototype = HTMLDialogElement.prototype;
		for (const [name, implementation] of Object.entries({
			showModal() {
				this.setAttribute("open", "");
			},
			close() {
				if (!this.open) return;
				this.removeAttribute("open");
				this.dispatchEvent(new Event("close"));
			},
		})) {
			original.set(name, Object.getOwnPropertyDescriptor(prototype, name));
			Object.defineProperty(prototype, name, {
				configurable: true,
				writable: true,
				value: implementation,
			});
		}
	});
	afterEach(() => {
		const prototype = HTMLDialogElement.prototype;
		for (const [name, descriptor] of original) {
			if (descriptor) Object.defineProperty(prototype, name, descriptor);
			else Reflect.deleteProperty(prototype, name);
		}
		original.clear();
	});
}
