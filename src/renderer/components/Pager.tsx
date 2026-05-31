import { useLang } from "../hooks/useLang";

type PagerProps = {
	page: number;
	totalPages: number;
	onPageChange: (page: number) => void;
};

export default function Pager({ page, totalPages, onPageChange }: PagerProps) {
	const { t } = useLang();
	return (
		<div className="mt-3 flex items-center justify-end gap-2 p-2 text-[#9ca3af] text-lg!">
			<button
				type="button"
				disabled={page <= 1}
				onClick={() => onPageChange(page - 1)}
				className="rounded-md border border-[#2a2a35] bg-white px-4 py-2 text-black text-sm! shadow-md disabled:opacity-50 dark:bg-black dark:text-white"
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
				className="rounded-md border border-[#2a2a35] bg-white px-4 py-2 text-black text-sm! shadow-md disabled:opacity-50 dark:bg-black dark:text-white"
			>
				{t("common.next")}
			</button>
		</div>
	);
}
