import { useLang } from "../hooks/useLang";

type PagerProps = {
	page: number;
	totalPages: number;
	onPageChange: (page: number) => void;
};

export default function Pager({ page, totalPages, onPageChange }: PagerProps) {
	const { t } = useLang();
	return (
		<div className="mt-3 flex items-center justify-end p-2 gap-2 text-lg! text-[#9ca3af]">
			<button
				type="button"
				disabled={page <= 1}
				onClick={() => onPageChange(page - 1)}
				className="rounded-md border text-black dark:text-white border-[#2a2a35] bg-white dark:bg-black px-4 py-2 disabled:opacity-50 shadow-md text-sm!"
			>
				{t("common.prev")}
			</button>
			<span className="text-xs">
				{t("common.page")} {page} / {Math.max(1, totalPages)}
			</span>
			<button
				type="button"
				disabled={page >= totalPages}
				onClick={() => onPageChange(page + 1)}
				className="rounded-md border text-black dark:text-white border-[#2a2a35] bg-white dark:bg-black px-4 py-2 disabled:opacity-50 shadow-md text-sm!"
			>
				{t("common.next")}
			</button>
		</div>
	);
}
