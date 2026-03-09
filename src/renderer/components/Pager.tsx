type PagerProps = {
	page: number;
	totalPages: number;
	onPageChange: (page: number) => void;
};

export default function Pager({ page, totalPages, onPageChange }: PagerProps) {
	return (
		<div className="mt-3 flex items-center justify-end gap-2 text-xs text-[#9ca3af]">
			<button
				type="button"
				disabled={page <= 1}
				onClick={() => onPageChange(page - 1)}
				className="rounded-md border border-[#2a2a35] px-2 py-1 disabled:opacity-50"
			>
				Prev
			</button>
			<span>
				Page {page} / {Math.max(1, totalPages)}
			</span>
			<button
				type="button"
				disabled={page >= totalPages}
				onClick={() => onPageChange(page + 1)}
				className="rounded-md border border-[#2a2a35] px-2 py-1 disabled:opacity-50"
			>
				Next
			</button>
		</div>
	);
}
