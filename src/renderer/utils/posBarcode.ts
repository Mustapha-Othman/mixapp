export const normalizeBarcodeDigits = (value: string): string =>
	value
		.replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
		.replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));

export const normalizeBarcodeCode = (value: string): string => normalizeBarcodeDigits(value).trim();

export const canUseVisibleProductAfterBarcodeMiss = (inputValue: string, activeSearchValue: string): boolean =>
	normalizeBarcodeCode(inputValue).toLowerCase() === normalizeBarcodeCode(activeSearchValue).toLowerCase();
