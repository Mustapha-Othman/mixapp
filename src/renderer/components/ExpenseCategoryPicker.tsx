import { Plus, X } from "lucide-react";
import { memo, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import type { ExpenseCategory } from "../../types/database";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { translateExpenseCategory } from "../utils/expenseCategoryLabel";
import ComboBox from "./ComboBox";

type ExpenseCategoryPickerProps = {
	value: string;
	onChange: (value: ExpenseCategory | string) => void;
	categories: string[];
	error?: string;
	inputClassName?: string;
};

const normalizeCategoryName = (value: string) => value.trim().toLowerCase();

function ExpenseCategoryPicker({
	value,
	onChange,
	categories,
	error,
	inputClassName,
}: ExpenseCategoryPickerProps) {
	const { t } = useLang();
	const { api, refreshBootstrap } = useAppActionsStore(
		useShallow((state) => ({
			api: state.actions.api,
			refreshBootstrap: state.actions.refreshBootstrap,
		})),
	);
	const [isAdding, setIsAdding] = useState(false);
	const [draftName, setDraftName] = useState("");
	const [draftError, setDraftError] = useState("");
	const [isSaving, setIsSaving] = useState(false);

	const categoryOptions = useMemo(
		() =>
			categories.map((category) => ({
				value: category,
				label: translateExpenseCategory(category, t),
				searchText: `${category} ${translateExpenseCategory(category, t)}`,
			})),
		[categories, t],
	);

	const knownCategoryKeys = useMemo(() => {
		const keys = new Set<string>();
		for (const category of categories) {
			keys.add(normalizeCategoryName(category));
			keys.add(normalizeCategoryName(translateExpenseCategory(category, t)));
		}
		return keys;
	}, [categories, t]);

	const saveCategory = async () => {
		const name = draftName.trim();
		const nameKey = normalizeCategoryName(name);
		if (!name) {
			setDraftError(t("expenses.categoryNameRequired"));
			return;
		}
		if (knownCategoryKeys.has(nameKey)) {
			setDraftError(t("expenses.categoryAlreadyExists"));
			return;
		}
		setIsSaving(true);
		setDraftError("");
		try {
			const created = await api.expenses.categories.create({ name });
			const selectedName = created?.name || name;
			await refreshBootstrap();
			onChange(selectedName);
			setDraftName("");
			setIsAdding(false);
		} catch (error) {
			const message = error instanceof Error ? error.message : "";
			setDraftError(
				message.toLowerCase().includes("already exists")
					? t("expenses.categoryAlreadyExists")
					: t("expenses.categoryCreateFailed"),
			);
		} finally {
			setIsSaving(false);
		}
	};

	return (
		<div className="space-y-2">
			<div className="flex items-end gap-2">
				<div className="min-w-0 flex-1">
					<ComboBox
						label={t("common.category")}
						ariaLabel={t("common.category")}
						placeholder={t("expenses.allCategories")}
						value={value}
						onChange={onChange}
						options={categoryOptions}
						allowCustomValue={false}
						error={error}
						className={inputClassName}
					/>
				</div>
				<button
					type="button"
					onClick={() => {
						setIsAdding((previous) => !previous);
						setDraftError("");
					}}
					className="mb-0 flex h-11 shrink-0 items-center gap-1 rounded-md border border-green-600 drop-shadow-sm drop-shadow-black/30 bg-green-600 px-2 text-xs font-black text-white hover:border-green-400 hover:bg-green-500"
				>
					{isAdding ? <X className="size-4" /> : <Plus className="size-4" />}
					<span className="hidden sm:inline">
						{t("expenses.addNewCategory")}
					</span>
				</button>
			</div>
			{error ? (
				<p className="text-xs font-semibold text-rose-600">{error}</p>
			) : null}
			{isAdding ? (
				<div className="rounded-md border border-slate-200 bg-slate-50 p-2 dark:border-[#2a2a35] dark:bg-[#0f0f10]">
					<div className="flex gap-2">
						<input
							value={draftName}
							onChange={(event) => {
								setDraftName(event.target.value);
								setDraftError("");
							}}
							onKeyDown={(event) => {
								if (event.key === "Enter") {
									event.preventDefault();
									void saveCategory();
								}
							}}
							placeholder={t("expenses.newCategoryName")}
							className="h-9 min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500 dark:border-[#2a2a35] dark:bg-[#15161a] dark:text-white"
						/>
						<button
							type="button"
							onClick={() => void saveCategory()}
							disabled={isSaving}
							className="h-9 rounded-md bg-blue-600 px-3 text-sm font-black text-white hover:bg-blue-700 disabled:opacity-60"
						>
							{t("common.save")}
						</button>
					</div>
					{draftError ? (
						<p className="mt-1 text-xs font-semibold text-rose-600">
							{draftError}
						</p>
					) : null}
				</div>
			) : null}
		</div>
	);
}

export default memo(ExpenseCategoryPicker);
