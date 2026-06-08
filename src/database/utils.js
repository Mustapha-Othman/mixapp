export const toPlain = (value) =>
	JSON.parse(
		JSON.stringify(value, (_key, nestedValue) => {
			if (typeof nestedValue === "bigint") {
				const asNumber = Number(nestedValue);
				return Number.isSafeInteger(asNumber) ? asNumber : nestedValue.toString();
			}
			return nestedValue;
		}),
	);

export const toNumber = (value, fallback = 0) => {
	if (typeof value === "boolean") {
		return value ? 1 : 0;
	}
	const normalizedText = `${value ?? ""}`.trim().toLowerCase();
	if (normalizedText === "true") {
		return 1;
	}
	if (normalizedText === "false") {
		return 0;
	}
	const parsedValue = Number.parseFloat(`${value ?? ""}`);
	return Number.isFinite(parsedValue) ? parsedValue : fallback;
};

export const toBoolean = (value, fallback = false) => {
	if (typeof value === "boolean") {
		return value;
	}
	if (value === null || value === undefined) {
		return fallback;
	}
	const normalizedText = `${value}`.trim().toLowerCase();
	if (normalizedText === "true") {
		return true;
	}
	if (normalizedText === "false") {
		return false;
	}
	return toNumber(value, fallback ? 1 : 0) !== 0;
};

export const toPositiveInteger = (value, fieldName) => {
	const parsedValue = Number.parseInt(`${value ?? ""}`, 10);
	if (!Number.isInteger(parsedValue) || parsedValue < 1) {
		throw new Error(`${fieldName} must be a positive integer.`);
	}
	return parsedValue;
};

export const toNonNegativeInteger = (value, fieldName) => {
	const parsedValue = Number.parseInt(`${value ?? ""}`, 10);
	if (!Number.isInteger(parsedValue) || parsedValue < 0) {
		throw new Error(`${fieldName} must be a non-negative integer.`);
	}
	return parsedValue;
};

export const normalizeText = (value) => `${value ?? ""}`.trim();

export const normalizeUsername = (value) => normalizeText(value).toLowerCase();

export const normalizeDigitsToAscii = (value) =>
	`${value ?? ""}`
		.replace(/[٠-٩]/g, (digit) => `${digit.charCodeAt(0) - 0x0660}`)
		.replace(/[۰-۹]/g, (digit) => `${digit.charCodeAt(0) - 0x06f0}`);

export const toPositiveIntegerArray = (value, fieldName) => {
	if (!Array.isArray(value)) {
		return [];
	}
	const parsed = [];
	for (const entry of value) {
		const parsedValue = Number.parseInt(`${entry ?? ""}`, 10);
		if (!Number.isInteger(parsedValue) || parsedValue < 1) {
			throw new Error(`${fieldName} must contain only positive integers.`);
		}
		parsed.push(parsedValue);
	}
	return [...new Set(parsed)];
};

export const sleep = (durationMs) =>
	new Promise((resolve) => {
		setTimeout(resolve, Math.max(0, Number.parseInt(`${durationMs ?? 0}`, 10) || 0));
	});

export const asNullableText = (value) => {
	const normalizedValue = normalizeText(value);
	return normalizedValue ? normalizedValue : null;
};

export const asNullableDate = (value) => {
	if (!value) {
		return null;
	}
	const parsedDate = new Date(value);
	if (Number.isNaN(parsedDate.getTime())) {
		throw new Error("Invalid date value provided.");
	}
	return parsedDate;
};
