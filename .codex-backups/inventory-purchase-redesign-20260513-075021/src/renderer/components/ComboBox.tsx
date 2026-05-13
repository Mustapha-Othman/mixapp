import { ChevronDown, X } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { useLang } from "../hooks/useLang";

type ComboBoxOption =
	| string
	| {
			value: string;
			label: string;
			searchText?: string;
			disabled?: boolean;
	  };

interface ComboBoxProps {
	value: string;
	onChange: (value: string) => void;
	options: ComboBoxOption[];
	placeholder?: string;
	label?: string;
	error?: string;
	ariaLabel?: string;
	disabled?: boolean;
	maxVisibleOptions?: number;
	emptyText?: string;
	allowCustomValue?: boolean;
}

const ComboBox = memo(function ComboBox({
	value,
	onChange,
	options,
	placeholder = "",
	label,
	error,
	ariaLabel,
	disabled = false,
	maxVisibleOptions = 80,
	emptyText,
	allowCustomValue = true,
}: ComboBoxProps) {
	const { t, uiLanguage } = useLang();

	const [isOpen, setIsOpen] = useState(false);
	const [searchTerm, setSearchTerm] = useState("");
	const [activeIndex, setActiveIndex] = useState(0);
	const inputRef = useRef<HTMLInputElement>(null);
	const containerRef = useRef<HTMLDivElement>(null);

	const normalizedOptions = useMemo(
		() =>
			options.map((option) =>
				typeof option === "string"
					? {
							value: option,
							label: option,
							searchText: option,
							disabled: false,
						}
					: {
							...option,
							searchText: option.searchText || option.label || option.value,
							disabled: Boolean(option.disabled),
						},
			),
		[options],
	);

	const selectedOption = useMemo(
		() => normalizedOptions.find((option) => option.value === value),
		[normalizedOptions, value],
	);

	useEffect(() => {
		if (!isOpen) {
			setSearchTerm(selectedOption?.label || value || "");
		}
	}, [isOpen, selectedOption, value]);

	const filteredOptions = useMemo(() => {
		const normalizedSearch = searchTerm.trim().toLowerCase();
		const nextOptions = normalizedSearch
			? normalizedOptions.filter((option) =>
					`${option.label} ${option.value} ${option.searchText || ""}`
						.toLowerCase()
						.includes(normalizedSearch),
				)
			: normalizedOptions;
		return nextOptions.slice(0, Math.max(10, maxVisibleOptions));
	}, [maxVisibleOptions, normalizedOptions, searchTerm]);

	const handleInputChange = useCallback(
		(e: React.ChangeEvent<HTMLInputElement>) => {
			setSearchTerm(e.target.value);
			if (allowCustomValue) {
				onChange(e.target.value);
			} else if (value) {
				onChange("");
			}
			setIsOpen(true);
		},
		[allowCustomValue, onChange, value],
	);

	const handleSelectOption = useCallback(
		(option: { value: string; label: string; disabled?: boolean }) => {
			if (option.disabled) {
				return;
			}
			onChange(option.value);
			setSearchTerm(option.label);
			setIsOpen(false);
		},
		[onChange],
	);

	const handleClear = useCallback(() => {
		setSearchTerm("");
		onChange("");
		setIsOpen(false);
		inputRef.current?.focus();
	}, [onChange]);

	const handleKeyDown = useCallback(
		(e: React.KeyboardEvent<HTMLInputElement>) => {
			if (e.key === "Escape") {
				setIsOpen(false);
				return;
			}
			if (e.key === "ArrowDown") {
				e.preventDefault();
				setIsOpen(true);
				setActiveIndex((prev) =>
					Math.min(prev + 1, filteredOptions.length - 1),
				);
				return;
			}
			if (e.key === "ArrowUp") {
				e.preventDefault();
				setActiveIndex((prev) => Math.max(prev - 1, 0));
				return;
			}
			if (e.key === "Enter" && isOpen && filteredOptions[activeIndex]) {
				e.preventDefault();
				handleSelectOption(filteredOptions[activeIndex]);
			}
		},
		[activeIndex, filteredOptions, handleSelectOption, isOpen],
	);

	useEffect(() => {
		setActiveIndex(0);
	}, [searchTerm, isOpen]);

	useEffect(() => {
		const handleClickOutside = (event: MouseEvent) => {
			if (
				containerRef.current &&
				!containerRef.current.contains(event.target as Node)
			) {
				setIsOpen(false);
			}
		};

		document.addEventListener("mousedown", handleClickOutside);
		return () => document.removeEventListener("mousedown", handleClickOutside);
	}, []);

	return (
		<div ref={containerRef} className="relative w-full">
			{label && (
				// biome-ignore lint/a11y/noLabelWithoutControl: <none label>
				<label className="block text-md text-black dark:text-white mb-1">
					{label}
				</label>
			)}

			<div className="relative">
				<input
					ref={inputRef}
					type="text"
					value={isOpen ? searchTerm : selectedOption?.label || value || ""}
					onChange={handleInputChange}
					onFocus={() => setIsOpen(true)}
					onKeyDown={handleKeyDown}
					placeholder={placeholder}
					aria-label={ariaLabel}
					disabled={disabled}
					role="combobox"
					aria-expanded={isOpen}
					className="w-full rounded-md border border-[#2a2a35] bg-white px-3 py-2 pr-3 text-sm text-black outline-none transition focus:border-[#6366f1] focus:ring-2 focus:ring-[#6366f1]/20 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#0f0f10] dark:text-white"
				/>

				<button
					type="button"
					onClick={() => {
						if (disabled) return;
						setIsOpen((prev) => !prev);
						inputRef.current?.focus();
					}}
					className={cn(
						"absolute top-1/2 -translate-y-1/2 rounded p-1 text-gray-500 hover:text-[#6366f1] dark:text-gray-300",
						uiLanguage === "ar" ? "left-2" : "right-8",
					)}
					aria-label={placeholder || ariaLabel || label}
					disabled={disabled}
				>
					<ChevronDown size={16} />
				</button>

				{value && !disabled && (
					<button
						type="button"
						onClick={handleClear}
						className={cn(
							"absolute top-1/2 -translate-y-1/2 rounded p-1 text-red-500 hover:bg-red-500 hover:text-white dark:text-red-300",
							uiLanguage === "ar" ? "left-8" : "right-2",
						)}
					>
						<X size={16} />
					</button>
				)}
			</div>

			{isOpen && filteredOptions.length > 0 && (
				<div className="absolute z-[70] w-full mt-1 overflow-hidden rounded-md border border-gray-200 bg-white shadow-xl dark:border-main dark:bg-[#0f0f10]">
					<div className="max-h-80 overflow-y-auto text-right">
						{filteredOptions.map((option, index) => (
							<button
								key={option.value}
								type="button"
								onMouseDown={(event) => {
									event.preventDefault();
									event.stopPropagation();
								}}
								onClick={() => handleSelectOption(option)}
								disabled={option.disabled}
								className={cn(
									`w-full px-3 py-2 text-sm text-black hover:bg-main hover:text-white disabled:cursor-not-allowed disabled:opacity-50 dark:text-white ${uiLanguage === "ar" ? "text-right pr-4" : "text-left pl-4"}`,
									(value === option.value || activeIndex === index) &&
										"bg-main text-white",
								)}
							>
								{option.label}
							</button>
						))}
					</div>
				</div>
			)}

			{isOpen && filteredOptions.length === 0 && (
				<div className="absolute z-[70] w-full mt-1 rounded-md border border-gray-200 bg-white p-3 shadow-xl dark:border-main dark:bg-[#0f0f10]">
					<p className="text-sm text-gray-600 dark:text-gray-300">
						{emptyText || t("common.nomatching")}
					</p>
				</div>
			)}

			{error && <p className="text-red-600 text-md mt-1">{error}</p>}
		</div>
	);
});

export default ComboBox;
