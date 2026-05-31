import { ChevronDown, X } from "lucide-react";
import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
	className?: string;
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
	className,
}: ComboBoxProps) {
	const { t, uiLanguage } = useLang();

	const [isOpen, setIsOpen] = useState(false);
	const [searchTerm, setSearchTerm] = useState("");
	const [activeIndex, setActiveIndex] = useState(0);
	const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
	const deferredSearchTerm = useDeferredValue(searchTerm);
	const inputRef = useRef<HTMLInputElement>(null);
	const containerRef = useRef<HTMLDivElement>(null);
	const dropdownRef = useRef<HTMLDivElement>(null);
	const repositionFrameRef = useRef<number | null>(null);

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
		const normalizedSearch = deferredSearchTerm.trim().toLowerCase();
		const nextOptions = normalizedSearch
			? normalizedOptions.filter((option) =>
					`${option.label} ${option.value} ${option.searchText || ""}`.toLowerCase().includes(normalizedSearch),
				)
			: normalizedOptions;
		return nextOptions.slice(0, Math.max(10, maxVisibleOptions));
	}, [deferredSearchTerm, maxVisibleOptions, normalizedOptions]);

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
				setActiveIndex((prev) => Math.min(prev + 1, filteredOptions.length - 1));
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
		void searchTerm;
		void isOpen;
		setActiveIndex(0);
	}, [searchTerm, isOpen]);

	useEffect(() => {
		if (!isOpen) {
			return;
		}
		const handleClickOutside = (event: MouseEvent) => {
			const target = event.target as Node;
			if (containerRef.current && !containerRef.current.contains(target) && !dropdownRef.current?.contains(target)) {
				setIsOpen(false);
			}
		};

		document.addEventListener("mousedown", handleClickOutside);
		return () => document.removeEventListener("mousedown", handleClickOutside);
	}, [isOpen]);

	const updateDropdownPosition = useCallback(() => {
		const inputElement = inputRef.current;
		if (!inputElement) return;
		const rect = inputElement.getBoundingClientRect();
		const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
		const availableBelow = viewportHeight - rect.bottom - 8;
		const maxHeight = Math.max(180, Math.min(320, availableBelow));
		setDropdownStyle({
			position: "fixed",
			top: rect.bottom + 4,
			left: rect.left,
			width: rect.width,
			maxHeight,
			zIndex: 20000,
		});
	}, []);

	const scheduleDropdownPosition = useCallback(() => {
		if (repositionFrameRef.current !== null) {
			window.cancelAnimationFrame(repositionFrameRef.current);
		}
		repositionFrameRef.current = window.requestAnimationFrame(() => {
			repositionFrameRef.current = null;
			updateDropdownPosition();
		});
	}, [updateDropdownPosition]);

	useLayoutEffect(() => {
		void searchTerm;
		void filteredOptions.length;
		if (!isOpen) return;
		scheduleDropdownPosition();
		return () => {
			if (repositionFrameRef.current !== null) {
				window.cancelAnimationFrame(repositionFrameRef.current);
				repositionFrameRef.current = null;
			}
		};
	}, [isOpen, scheduleDropdownPosition, searchTerm, filteredOptions.length]);

	useEffect(() => {
		if (!isOpen) return;
		const handleReposition = () => scheduleDropdownPosition();
		window.addEventListener("resize", handleReposition);
		window.addEventListener("scroll", handleReposition, true);
		return () => {
			window.removeEventListener("resize", handleReposition);
			window.removeEventListener("scroll", handleReposition, true);
		};
	}, [isOpen, scheduleDropdownPosition]);

	const dropdownContent =
		isOpen && filteredOptions.length > 0 ? (
			<div
				ref={dropdownRef}
				style={dropdownStyle}
				className="overflow-hidden rounded-md border border-gray-200 bg-white shadow-xl dark:border-main dark:bg-[#0f0f10]"
			>
				<div className="overflow-y-auto text-right" style={{ maxHeight: dropdownStyle.maxHeight }}>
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
								`w-full px-3 py-2 text-black text-sm hover:bg-main hover:text-white disabled:cursor-not-allowed disabled:opacity-50 dark:text-white ${uiLanguage === "ar" ? "pr-4 text-right" : "pl-4 text-left"}`,
								(value === option.value || activeIndex === index) && "bg-main text-white",
							)}
						>
							{option.label}
						</button>
					))}
				</div>
			</div>
		) : isOpen && filteredOptions.length === 0 ? (
			<div
				ref={dropdownRef}
				style={dropdownStyle}
				className="rounded-md border border-gray-200 bg-white p-3 shadow-xl dark:border-main dark:bg-[#0f0f10]"
			>
				<p className="text-gray-600 text-sm dark:text-gray-300">{emptyText || t("common.nomatching")}</p>
			</div>
		) : null;

	return (
		<div ref={containerRef} className="relative w-full">
			{label && (
				// biome-ignore lint/a11y/noLabelWithoutControl: <none label>
				<label className="mb-1 block text-black text-md dark:text-white">{label}</label>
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
					aria-invalid={Boolean(error)}
					className={cn(
						"w-full rounded-md border border-[#2a2a35] bg-white px-3 py-1 pr-3 text-black text-md! outline-none transition focus:border-main focus:ring-2 focus:ring-main/20 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#0f0f10] dark:text-white",
						error &&
							"border-rose-400 bg-rose-50 focus:border-rose-500 focus:ring-rose-500/20 dark:border-rose-500/70 dark:bg-rose-500/10",
						className,
					)}
				/>

				<button
					type="button"
					onClick={() => {
						if (disabled) return;
						setIsOpen((prev) => !prev);
						inputRef.current?.focus();
					}}
					className={cn(
						"absolute top-1/2 -translate-y-1/2 rounded p-1 text-gray-500 hover:text-main dark:text-gray-300",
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

			{typeof document !== "undefined" && dropdownContent ? createPortal(dropdownContent, document.body) : null}

			{error && <p className="mt-1 font-bold text-rose-600 text-xs dark:text-rose-400">{error}</p>}
		</div>
	);
});

export default ComboBox;
