import { X } from "lucide-react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { useLang } from "../hooks/useLang";

interface ComboBoxProps {
	value: string;
	onChange: (value: string) => void;
	options: string[];
	placeholder?: string;
	label?: string;
	error?: string;
	ariaLabel?: string;
}

const ComboBox = memo(function ComboBox({
	value,
	onChange,
	options,
	placeholder = "",
	label,
	error,
	ariaLabel,
}: ComboBoxProps) {
	const { t, uiLanguage } = useLang();

	const [isOpen, setIsOpen] = useState(false);
	const inputRef = useRef<HTMLInputElement>(null);
	const containerRef = useRef<HTMLDivElement>(null);

	// ✅ single source of truth
	const searchTerm = value;

	const filteredOptions = options.filter((option) =>
		option.toLowerCase().includes(searchTerm.toLowerCase()),
	);

	const handleInputChange = useCallback(
		(e: React.ChangeEvent<HTMLInputElement>) => {
			onChange(e.target.value);
			setIsOpen(true);
		},
		[onChange],
	);

	const handleSelectOption = useCallback(
		(option: string) => {
			onChange(option);
			setIsOpen(false);
		},
		[onChange],
	);

	const handleClear = useCallback(() => {
		onChange("");
		setIsOpen(false);
		inputRef.current?.focus();
	}, [onChange]);

	const handleKeyDown = useCallback(
		(e: React.KeyboardEvent<HTMLInputElement>) => {
			if (e.key === "Escape") setIsOpen(false);
			if (e.key === "ArrowDown") setIsOpen(true);
		},
		[],
	);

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
					value={searchTerm}
					onChange={handleInputChange}
					onFocus={() => setIsOpen(true)}
					onKeyDown={handleKeyDown}
					placeholder={placeholder}
					aria-label={ariaLabel}
					className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 pr-8"
				/>

				{searchTerm && (
					<button
						type="button"
						onClick={handleClear}
						className="absolute right-2 top-1/2 -translate-y-1/2"
					>
						<X size={16} />
					</button>
				)}
			</div>

			{isOpen && filteredOptions.length > 0 && (
				<div className="absolute z-50 w-full mt-1 bg-[#0f0f10] border border-black dark:border-main rounded-md overflow-y-hidden">
					<div className="max-h-80 overflow-y-auto text-right">
						{filteredOptions.map((option) => (
							<button
								key={option}
								type="button"
								onClick={() => handleSelectOption(option)}
								className={cn(
									`w-full text-left px-3 py-2 text-sm hover:bg-main hover:text-white ${uiLanguage === "ar" ? "text-right pr-4" : "text-left pl-4"}`,
									searchTerm === option && "bg-main text-white",
								)}
							>
								{option}
							</button>
						))}
					</div>
				</div>
			)}

			{isOpen && filteredOptions.length === 0 && searchTerm && (
				<div className="absolute z-50 w-full mt-1 p-3 border rounded-md bg-[#0f0f10]">
					<p className="text-sm text-gray-300">{t("common.nomatching")}</p>
				</div>
			)}

			{error && <p className="text-red-600 text-md mt-1">{error}</p>}
		</div>
	);
});

export default ComboBox;
