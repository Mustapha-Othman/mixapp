import { CircleX, X } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef } from "react";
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
};

export default function Modal({
	title,
	open,
	t,
	onClose,
	noClose = true,
	children,
	footer,
	size,
}: ModalProps) {
	const containerRef = useRef<HTMLDivElement>(null);
	const uiLanguage = useUiStore((state) => state.uiLanguage);
	const fallbackTranslator = useMemo(
		() => createTranslator(uiLanguage),
		[uiLanguage],
	);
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

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Enter") {
				const activeElement = document.activeElement;

				// Don't trigger if we're in a textarea or already on a button/link
				if (activeElement) {
					const tagName = activeElement.tagName.toUpperCase();
					if (
						tagName === "TEXTAREA" ||
						tagName === "BUTTON" ||
						tagName === "A"
					) {
						return;
					}
					// Check for react-select or other custom inputs that might handle Enter
					if (activeElement.classList.contains("select__input")) {
						return;
					}
				}

				const container = containerRef.current;
				if (!container) return;

				const buttons = Array.from(container.querySelectorAll("button"));

				// Find candidates for submission
				const candidates = buttons.filter((b) => {
					if (b.disabled || b.offsetParent === null) return false;

					const text = b.textContent?.toLowerCase() || "";
					const className = b.className;

					// Exclude close/cancel buttons
					const isCancellation = [
						"cancel",
						"close",
						"clear",
						"back",
						"no",
						"إلغاء",
						"إغلاق",
						"مسح",
						"رجوع",
					].some((t) => text.includes(t));
					if (isCancellation && !text.includes("confirm")) return false; // "confirm cancel" check

					// Include if type/color/text matches
					if (b.type === "submit") return true;
					if (
						className.includes("bg-[#6366f1]") ||
						className.includes("bg-main") ||
						className.includes("bg-indigo") ||
						className.includes("bg-blue") ||
						className.includes("bg-green")
					)
						return true;

					const isConfirmation = [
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
					].some((t) => text.includes(t));
					return isConfirmation;
				});

				// Usually the primary action is the last button (right side)
				const submitButton = candidates.pop();

				if (submitButton) {
					e.preventDefault();
					submitButton.click();
				}
			}
		};

		window.addEventListener("keydown", handleKeyDown, true);
		return () => window.removeEventListener("keydown", handleKeyDown, true);
	}, [open]);

	if (!open) {
		return null;
	}

	return (
		<div
			ref={containerRef}
			className="modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
		>
			<div
				className={cn(
					"modal-panel w-full max-w-3xl rounded-xl border border-[#2a2a35] bg-[#1a1a1f] overflow-hidden",
					size,
				)}
			>
				<div className="flex items-center justify-between border-b border-[#2a2a35] px-5 py-3">
					<h3 className="text-2xl font-semibold text-[#f1f1f3]">{title}</h3>
					{noClose === true ? (
						<button
							type="button"
							onClick={onClose}
							className="rounded-md border border-[#2a2a35] bg-white px-5 py-2 text-sm! text-red-700 hover:bg-red-900 hover:text-white dark:bg-red-800 dark:text-white flex gap-2 items-center font-bold!"
						>
							<X className="size-5 stroke-5" />
							{modalCloseText}
						</button>
					) : null}
				</div>
				<div className="modal-scroll-area max-h-[70vh] overflow-auto p-5">
					{children}
				</div>
				{footer && (
					<div className="modal-footer w-full bg-white dark:bg-main-black p-5 rounded-b-xl">
						{footer}
					</div>
				)}
			</div>
		</div>
	);
}
