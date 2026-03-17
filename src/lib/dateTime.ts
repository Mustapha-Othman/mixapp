export type DateUiLanguage = "en" | "ar";

type DateInput = string | number | Date | null | undefined;

const DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
	year: "numeric",
	month: "short",
	day: "numeric",
	hour: "numeric",
	minute: "2-digit",
	hour12: true,
};

const toLocale = (language: DateUiLanguage) =>
	language === "ar" ? "ar-EG" : "en-EG";

export const toValidDate = (value: DateInput): Date | null => {
	if (value === null || value === undefined || value === "") {
		return null;
	}
	if (value instanceof Date) {
		return Number.isNaN(value.getTime()) ? null : value;
	}
	if (typeof value === "number") {
		const parsedFromNumber = new Date(value);
		return Number.isNaN(parsedFromNumber.getTime()) ? null : parsedFromNumber;
	}
	const raw = `${value}`.trim();
	if (!raw) {
		return null;
	}
	const normalized = raw.includes("T") ? raw : raw.replace(" ", "T");
	const parsedFromString = new Date(normalized);
	if (!Number.isNaN(parsedFromString.getTime())) {
		return parsedFromString;
	}
	const fallbackParsed = new Date(raw);
	return Number.isNaN(fallbackParsed.getTime()) ? null : fallbackParsed;
};

export const formatHumanDateTime = (
	value: DateInput,
	language: DateUiLanguage = "en",
	fallback = "-",
) => {
	const date = toValidDate(value);
	if (!date) {
		return fallback;
	}
	return new Intl.DateTimeFormat(toLocale(language), DATE_TIME_OPTIONS).format(
		date,
	);
};
