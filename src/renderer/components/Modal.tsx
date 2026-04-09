import { CircleX, X } from "lucide-react";
import { type ReactNode, useMemo } from "react";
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

	if (!open) {
		return null;
	}

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
			<div
				className={cn(
					"w-full max-w-3xl rounded-xl border border-[#2a2a35] bg-[#1a1a1f] shadow-2xl overflow-hidden",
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
				<div className="max-h-[70vh] overflow-auto p-5">{children}</div>
				{footer && (
					<div className="sticky w-full bg-white dark:bg-main-black bottom-0 left-0 p-5 rounded-b-xl">
						{footer}
					</div>
				)}
			</div>
		</div>
	);
}
