import { normalizeDigitsToAscii, normalizeText } from "../utils.js";

export const INVENTORY_SKU_MAX_LENGTH = 48;
export const INVENTORY_TYPE_VALUES = ["FOR_SALE", "INTERNAL_USE", "BOTH"];

export const normalizeInventoryType = (value, fallback = "") => {
	const raw = normalizeText(value);
	if (!raw) {
		return fallback;
	}
	const upper = raw.toUpperCase();
	if (INVENTORY_TYPE_VALUES.includes(upper)) {
		return upper;
	}
	const lower = raw.toLowerCase();
	if (lower === "for_sale" || lower === "for sale" || lower === "forsale") {
		return "FOR_SALE";
	}
	if (lower === "internal_use" || lower === "internal use" || lower === "internal-use" || lower === "internal") {
		return "INTERNAL_USE";
	}
	if (lower === "both") {
		return "BOTH";
	}
	return fallback;
};

const ARABIC_TO_LATIN_MAP = {
	ء: "a",
	آ: "a",
	أ: "a",
	ؤ: "o",
	إ: "e",
	ئ: "i",
	ا: "a",
	ب: "b",
	ة: "a",
	ت: "t",
	ث: "th",
	ج: "j",
	ح: "h",
	خ: "kh",
	د: "d",
	ذ: "z",
	ر: "r",
	ز: "z",
	س: "s",
	ش: "sh",
	ص: "s",
	ض: "d",
	ط: "t",
	ظ: "z",
	ع: "a",
	غ: "gh",
	ف: "f",
	ق: "q",
	ك: "k",
	ل: "l",
	م: "m",
	ن: "n",
	ه: "h",
	و: "o",
	ى: "a",
	ي: "i",
	پ: "p",
	چ: "ch",
	ڤ: "v",
	گ: "g",
};

const transliterateArabicToAscii = (value) =>
	normalizeDigitsToAscii(`${value ?? ""}`)
		.replace(/[ًٌٍَُِّْـ]/g, "")
		.replace(/[\u0600-\u06FF]/g, (char) => ARABIC_TO_LATIN_MAP[char] ?? " ");

export const buildSkuFromName = (name) => {
	const normalizedName = transliterateArabicToAscii(normalizeText(name))
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "");
	const slug = normalizedName
		.toUpperCase()
		.replace(/[^A-Z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.replace(/-{2,}/g, "-")
		.slice(0, INVENTORY_SKU_MAX_LENGTH);
	if (slug) {
		return slug;
	}
	if (!normalizedName) {
		return "";
	}

	let hash = 0;
	for (const char of normalizedName) {
		hash = (Math.imul(hash, 31) + (char.codePointAt(0) || 0)) >>> 0;
	}
	return `SKU-${hash.toString(36).toUpperCase().padStart(6, "0")}`.slice(0, INVENTORY_SKU_MAX_LENGTH);
};

const buildSkuWithSuffix = (baseSku, suffix) => {
	const normalizedBase = normalizeText(baseSku).replace(/-+$/g, "");
	const suffixText = `${suffix}`;
	const baseMaxLength = Math.max(1, INVENTORY_SKU_MAX_LENGTH - (suffixText.length + 1));
	const trimmedBase = normalizedBase.slice(0, baseMaxLength);
	return `${trimmedBase}-${suffixText}`;
};

export const resolveUniqueInventorySku = async (prisma, preferredSku) => {
	const baseSku = normalizeText(preferredSku).slice(0, INVENTORY_SKU_MAX_LENGTH);
	if (!baseSku) {
		return "";
	}
	let attempt = 0;
	while (attempt < 1000) {
		const candidateSku = attempt === 0 ? baseSku : buildSkuWithSuffix(baseSku, attempt + 1);
		const existing = await prisma.inventoryItem.findUnique({
			where: { sku: candidateSku },
			select: { id: true },
		});
		if (!existing) {
			return candidateSku;
		}
		attempt += 1;
	}
	throw new Error("Unable to generate a unique inventory SKU.");
};
