import { X } from "lucide-react";
import { type MouseEvent, type ReactNode, useEffect, useId, useMemo, useRef } from "react";
import { createTranslator } from "../../lib/lang";
import { cn } from "../../lib/utils";
import { useUiStore } from "../stores/uiStore";

type ModalProps = {
	title: string;
	open: boolean;
	noClose?: boolean;
	onClose: () => void;
	children: ReactNode;
	t?: (key: string) => string;
	footer?: ReactNode;
	size?: string;
	submitOnEnter?: boolean;
	closeOnEscape?: boolean;
	closeVariant?: "default" | "icon";
};

const modalStack: string[] = [];

const isVisibleElement = (element: HTMLElement) => {
	const rect = element.getBoundingClientRect();
	return rect.width > 0 && rect.height > 0;
};

const focusableSelector = [
	'a[href]',
	'button:not([disabled])',
	'textarea:not([disabled]):not([readonly])',
	'input:not([type="hidden"]):not([disabled]):not([readonly])',
	'select:not([disabled])',
	'[tabindex]:not([tabindex="-1"])',
].join(",");

const isEditableElement = (
	element: Element | null,
): element is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement => {
	if (element instanceof HTMLInputElement) {
		return !element.disabled && !element.readOnly && element.type !== "hidden";
	}
	if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {
		return !element.disabled;
	}
	return false;
};

const isCancellationButton = (button: HTMLButtonElement) => {
	const text = button.textContent?.toLowerCase() || "";
	return ["cancel", "close", "clear", "back", "no", "إلغاء", "إغلاق", "مسح", "رجوع"].some((value) =>
		text.includes(value),
	);
};

const isPrimaryActionButton = (button: HTMLButtonElement) => {
	if (button.disabled || !isVisibleElement(button) || isCancellationButton(button)) {
		return false;
	}
	const text = button.textContent?.toLowerCase() || "";
	const className = typeof button.className === "string" ? button.className : "";
	if (button.type === "submit") {
		return true;
	}
	if (
		className.includes("bg-[#6366f1]") ||
		className.includes("bg-main") ||
		className.includes("bg-indigo") ||
		className.includes("bg-blue") ||
		className.includes("bg-green") ||
		className.includes("bg-emerald")
	) {
		return true;
	}
	return [
		"confirm",
		"save",
		"submit",
		"create",
		"update",
		"add",
		"ok",
		"yes",
		"تأكيد",
		"حفظ",
		"إنشاء",
		"تحديث",
		"إضافة",
	].some((value) => text.includes(value));
};

const focusFirstEditableControl = (container: HTMLElement) => {
	const activeElement = document.activeElement;
	if (isEditableElement(activeElement) && container.contains(activeElement)) {
		return;
	}

	const invalidSelector =
		'input[aria-invalid="true"]:not([disabled]):not([readonly]), textarea[aria-invalid="true"]:not([disabled]):not([readonly]), select[aria-invalid="true"]:not([disabled])';
	const fallbackSelector =
		'input:not([type="hidden"]):not([disabled]):not([readonly]), textarea:not([disabled]):not([readonly]), select:not([disabled])';
	const candidates = Array.from(container.querySelectorAll<HTMLElement>(`${invalidSelector}, ${fallbackSelector}`));
	const target = candidates.find((element) => isVisibleElement(element) && isEditableElement(element));
	target?.focus({ preventScroll: true });
};

const getFocusableElements = (container: HTMLElement) =>
	Array.from(container.querySelectorAll<HTMLElement>(focusableSelector)).filter(
		(element) => isVisibleElement(element) && !element.hasAttribute("disabled") && element.getAttribute("aria-hidden") !== "true",
	);

export default function Modal({
	title,
	open,
	t,
	onClose,
	noClose = true,
	children,
	footer,
	size,
	submitOnEnter = true,
	closeOnEscape = false,
	closeVariant = "default",
}: ModalProps) {
	const modalId = useId();
	const containerRef = useRef<HTMLDivElement>(null);
	const titleId = `${modalId}-title`;
	const previouslyFocusedRef = useRef<Element | null>(null);
	const uiLanguage = useUiStore((state) => state.uiLanguage);
	const fallbackTranslator = useMemo(() => createTranslator(uiLanguage), [uiLanguage]);
	const translate = t || fallbackTranslator;
	const modalCloseText = useMemo(() => {
		const nextCloseText = translate("modal.close");
		if (nextCloseText !== "modal.close") {
			return nextCloseText;
		}
		const commonCloseText = translate("common.close");
		if (commonCloseText !== "common.close") {
			return commonCloseText;
		}
		const legacyCloseText = translate("modeal.close");
		if (legacyCloseText !== "modeal.close") {
			return legacyCloseText;
		}
		return "Close";
	}, [translate]);

	useEffect(() => {
		if (!open) return;
		previouslyFocusedRef.current = document.activeElement;
		modalStack.push(modalId);

		return () => {
			const stackIndex = modalStack.lastIndexOf(modalId);
			if (stackIndex >= 0) {
				modalStack.splice(stackIndex, 1);
			}
			const previousElement = previouslyFocusedRef.current;
			if (previousElement instanceof HTMLElement && document.contains(previousElement)) {
				previousElement.focus({ preventScroll: true });
			}
		};
	}, [open, modalId]);

	useEffect(() => {
		if (!open) return;

		const handleKeyDown = (e: KeyboardEvent) => {
			if (modalStack.at(-1) !== modalId) {
				return;
			}
			const container = containerRef.current;
			if (!container) return;
			if (e.key === "Escape" && closeOnEscape) {
				e.preventDefault();
				onClose();
				return;
			}

			if (e.key === "Tab") {
				const focusableElements = getFocusableElements(container);
				if (focusableElements.length < 1) {
					e.preventDefault();
					container.focus({ preventScroll: true });
					return;
				}
				const firstElement = focusableElements[0];
				const lastElement = focusableElements.at(-1);
				const activeElement = document.activeElement;
				if (e.shiftKey && activeElement === firstElement) {
					e.preventDefault();
					lastElement?.focus({ preventScroll: true });
				} else if (!e.shiftKey && activeElement === lastElement) {
					e.preventDefault();
					firstElement.focus({ preventScroll: true });
				}
				return;
			}

			if (e.key === "Enter" && submitOnEnter) {
				const activeElement = document.activeElement;

				// Don't trigger if we're in a textarea or already on a button/link
				if (activeElement) {
					const tagName = activeElement.tagName.toUpperCase();
					if (tagName === "TEXTAREA" || tagName === "BUTTON" || tagName === "A") {
						return;
					}
					// Check for react-select or other custom inputs that might handle Enter
					if (activeElement.classList.contains("select__input")) {
						return;
					}
				}

				const buttons = Array.from(container.querySelectorAll("button"));

				const candidates = buttons.filter(isPrimaryActionButton);

				// Usually the primary action is the last button (right side)
				const submitButton = candidates.pop();

				if (submitButton) {
					e.preventDefault();
					submitButton.click();
					window.setTimeout(() => focusFirstEditableControl(container), 0);
					window.setTimeout(() => focusFirstEditableControl(container), 150);
				}
			}
		};

		window.addEventListener("keydown", handleKeyDown, true);
		return () => window.removeEventListener("keydown", handleKeyDown, true);
	}, [closeOnEscape, onClose, open, modalId, submitOnEnter]);

	const handleOverlayClick = (event: MouseEvent<HTMLDivElement>) => {
		const target = event.target instanceof HTMLElement ? event.target.closest("button") : null;
		if (!(target instanceof HTMLButtonElement) || !isPrimaryActionButton(target)) {
			return;
		}
		const container = containerRef.current;
		if (!container) {
			return;
		}
		window.setTimeout(() => focusFirstEditableControl(container), 0);
		window.setTimeout(() => focusFirstEditableControl(container), 150);
		window.setTimeout(() => focusFirstEditableControl(container), 350);
	};

	if (!open) {
		return null;
	}

	return (
		<div
			ref={containerRef}
			onClickCapture={handleOverlayClick}
			role="dialog"
			aria-modal="true"
			aria-labelledby={titleId}
			tabIndex={-1}
			className="modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
		>
			<div
				className={cn(
					"modal-panel w-full max-w-3xl overflow-hidden rounded-xl border border-[#2a2a35] bg-main-black",
					size,
				)}
			>
				<div className="flex items-center justify-between border-[#2a2a35] border-b bg-(--white) px-5 py-3">
					<h3 id={titleId} className="text-balance font-semibold text-2xl text-[#f1f1f3]">
						{title}
					</h3>
					{noClose === true ? (
						<button
							type="button"
							onClick={onClose}
							aria-label={closeVariant === "icon" ? modalCloseText : undefined}
							className={cn(
								"flex items-center justify-center rounded-md border border-[#2a2a35] bg-white font-bold! text-red-700 text-sm! hover:bg-red-900 hover:text-white dark:bg-red-800 dark:text-white",
								closeVariant === "icon" ? "size-10" : "gap-2 px-5 py-2",
							)}
						>
							<X className="size-5 stroke-5" />
							{closeVariant === "default" ? modalCloseText : null}
						</button>
					) : null}
				</div>
				<div className="modal-scroll-area max-h-[80vh] overflow-auto bg-(--white) p-5">{children}</div>
				{footer && <div className="modal-footer w-full rounded-b-xl bg-white p-5 dark:bg-main-black">{footer}</div>}
			</div>
		</div>
	);
}
