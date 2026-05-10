import {
	differenceInCalendarDays,
	format,
	startOfMonth,
	startOfWeek,
} from "date-fns";
import { CalendarDays } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
	Bar,
	BarChart,
	CartesianGrid,
	Legend,
	Line,
	LineChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import { useShallow } from "zustand/react/shallow";
import { formatHumanDateTime } from "../../lib/dateTime";
import { cn } from "../../lib/utils";
import type {
	ApiListResult,
	AppConfig,
	AuditLogEntry,
	AuditLogSummary,
	CashierActivityRow,
	UserRole,
} from "../../types/database";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useOperationsStore } from "../stores/operationsStore";

type UiLanguage = "en" | "ar";
type Translate = (key: string) => string;

const cx = (...classes: Array<string | false | null | undefined>) =>
	classes.filter(Boolean).join(" ");

const emptyAuditResult = (): ApiListResult<AuditLogEntry> => ({
	rows: [],
	total: 0,
	page: 1,
	pageSize: 25,
	totalPages: 1,
});

const toDisplayDate = (
	value: string | null | undefined,
	uiLanguage: UiLanguage = "en",
) => formatHumanDateTime(value, uiLanguage, "-");

const normalizeLookupKey = (value: string) =>
	`${value || ""}`
		.replace(/\[\d+\]/g, "")
		.replace(/([a-z0-9])([A-Z])/g, "$1_$2")
		.replace(/[^a-zA-Z0-9]+/g, "_")
		.replace(/^_+|_+$/g, "")
		.toLowerCase();

const humanizeText = (value: string) =>
	`${value || ""}`
		.replace(/\[\d+\]/g, "")
		.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
		.replace(/[._-]+/g, " ")
		.replace(/\s+/g, " ")
		.trim();

const getTranslationValue = (t: Translate, key: string) => {
	const translated = t(key);
	return translated === key ? null : translated;
};

const translateFromTokens = (
	raw: string,
	t: Translate,
	uiLanguage: UiLanguage,
) => {
	const tokens = normalizeLookupKey(raw).split("_").filter(Boolean);
	if (tokens.length < 1) {
		return humanizeText(raw);
	}
	const translatedTokens = tokens.map(
		(token) => getTranslationValue(t, `reportTokens.${token}`) || token,
	);
	const hasTranslatedToken = translatedTokens.some(
		(token, index) => token !== tokens[index],
	);
	if (uiLanguage === "ar" && hasTranslatedToken) {
		return translatedTokens.join(" ");
	}
	return humanizeText(raw);
};

const translateFieldSegment = (
	segment: string,
	t: Translate,
	uiLanguage: UiLanguage,
) => {
	const normalized = normalizeLookupKey(segment);
	if (!normalized) {
		return "";
	}
	return (
		getTranslationValue(t, `reportFields.${normalized}`) ||
		translateFromTokens(segment, t, uiLanguage)
	);
};

const translateReportFieldLabel = (
	field: string,
	t: Translate,
	uiLanguage: UiLanguage,
) => {
	const normalized = normalizeLookupKey(field);
	const direct = normalized
		? getTranslationValue(t, `reportFields.${normalized}`)
		: null;
	if (direct) {
		return direct;
	}
	const pathSegments = `${field || ""}`
		.replace(/\[\d+\]/g, "")
		.split(".")
		.filter(Boolean);
	if (pathSegments.length < 1) {
		return humanizeText(field);
	}
	return pathSegments
		.map((segment) => translateFieldSegment(segment, t, uiLanguage))
		.filter(Boolean)
		.join(" / ");
};

const looksLikeDateValue = (text: string) =>
	/^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?/.test(text) ||
	/^\d{4}\/\d{2}\/\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?/.test(text);

const isIdentifierLikeValue = (text: string) =>
	/^[A-Z0-9_ -]+$/.test(text) ||
	/^[a-z0-9._-]+$/.test(text) ||
	(/^[A-Za-z0-9._-]+$/.test(text) && !/\s/.test(text));

const isDateField = (fieldKey?: string) => {
	if (!fieldKey) {
		return false;
	}
	const field = normalizeLookupKey(fieldKey);
	return (
		field.includes("date") ||
		field.includes("time") ||
		field.includes("timestamp") ||
		field.endsWith("_at")
	);
};

const stringifyValue = (value: unknown) => {
	if (value === null || value === undefined) {
		return "";
	}
	if (typeof value === "string") {
		return value;
	}
	if (
		typeof value === "number" ||
		typeof value === "boolean" ||
		typeof value === "bigint"
	) {
		return `${value}`;
	}
	try {
		return JSON.stringify(value);
	} catch {
		return `${value}`;
	}
};

const translateReportValue = (
	value: unknown,
	t: Translate,
	uiLanguage: UiLanguage,
	fieldKey?: string,
) => {
	if (value === null || value === undefined) {
		return "";
	}
	if (typeof value === "boolean") {
		const translated = getTranslationValue(
			t,
			`reportValues.${value ? "true" : "false"}`,
		);
		return translated || `${value}`;
	}
	if (typeof value === "number" || typeof value === "bigint") {
		return `${value}`;
	}
	if (typeof value !== "string") {
		return stringifyValue(value);
	}
	const text = value.trim();
	if (!text) {
		return "";
	}
	if (isDateField(fieldKey) || looksLikeDateValue(text)) {
		return toDisplayDate(text, uiLanguage);
	}
	const normalizedValue = normalizeLookupKey(text);
	const fieldPrefix = fieldKey ? `${normalizeLookupKey(fieldKey)}_` : "";
	const fieldSpecificKey = fieldPrefix
		? `reportValues.${fieldPrefix}${normalizedValue}`
		: "";
	if (fieldSpecificKey) {
		const fieldSpecificTranslation = getTranslationValue(t, fieldSpecificKey);
		if (fieldSpecificTranslation) {
			return fieldSpecificTranslation;
		}
	}
	const directTranslation = getTranslationValue(
		t,
		`reportValues.${normalizedValue}`,
	);
	if (directTranslation) {
		return directTranslation;
	}
	if (uiLanguage === "ar" && isIdentifierLikeValue(text)) {
		return translateFromTokens(text, t, uiLanguage);
	}
	return text;
};

const translateAuditDetailText = (
	value: string | null | undefined,
	t: Translate,
	uiLanguage: UiLanguage,
) => {
	const text = `${value ?? ""}`.trim();
	if (!text) {
		return "-";
	}

	const direct = getTranslationValue(t, text);
	if (direct) {
		return direct;
	}

	const normalized = normalizeLookupKey(text);
	const normalizedValueTranslation = normalized
		? getTranslationValue(t, `reportValues.${normalized}`)
		: null;
	if (normalizedValueTranslation) {
		return normalizedValueTranslation;
	}

	if (uiLanguage === "ar") {
		let match: RegExpMatchArray | null = null;

		if (text === "Activity log viewed.") {
			return "تم عرض سجل النشاط.";
		}
		if (text === "Cashier activity dashboard viewed.") {
			return "تم عرض لوحة نشاط أمين الصندوق.";
		}
		if (text === "User logged in successfully.") {
			return "تم تسجيل دخول المستخدم بنجاح.";
		}
		if (text === "Invalid username or PIN.") {
			return t("validation.loginFailed");
		}
		if (text === "User PIN updated.") {
			return "تم تحديث رمز PIN للمستخدم.";
		}
		if (text === "Application settings updated.") {
			return "تم تحديث إعدادات التطبيق.";
		}
		if (text === "Default tax rate changed.") {
			return "تم تغيير معدل الضريبة الافتراضي.";
		}
		if (text === "Sale cancelled after payment was entered.") {
			return "تم إلغاء البيع بعد إدخال عملية الدفع.";
		}

		match = text.match(/^Database backup created at (.+)\.$/);
		if (match) {
			return `تم إنشاء نسخة احتياطية لقاعدة البيانات في ${match[1]}.`;
		}
		match = text.match(/^Database restored from (.+)\.$/);
		if (match) {
			return `تمت استعادة قاعدة البيانات من ${match[1]}.`;
		}
		match = text.match(/^Account is locked until (.+)\.$/);
		if (match) {
			return `الحساب مقفل حتى ${match[1]}.`;
		}
		match = text.match(
			/^Account locked for (\d+) minutes after repeated failures\.$/,
		);
		if (match) {
			return `تم قفل الحساب لمدة ${match[1]} دقيقة بعد محاولات فاشلة متكررة.`;
		}
		match = text.match(/^User "(.+)" created\.$/);
		if (match) {
			return `تم إنشاء المستخدم "${match[1]}".`;
		}
		match = text.match(/^User "(.+)" updated\.$/);
		if (match) {
			return `تم تحديث المستخدم "${match[1]}".`;
		}
		match = text.match(/^User "(.+)" disabled by admin\.$/);
		if (match) {
			return `تم تعطيل المستخدم "${match[1]}" بواسطة المدير.`;
		}
		match = text.match(/^Customer "(.+)" created\.$/);
		if (match) {
			return `تم إنشاء العميل "${match[1]}".`;
		}
		match = text.match(/^Customer "(.+)" updated\.$/);
		if (match) {
			return `تم تحديث العميل "${match[1]}".`;
		}
		match = text.match(/^Customer "(.+)" soft deleted\.$/);
		if (match) {
			return `تم حذف العميل "${match[1]}" حذفًا مرنًا.`;
		}
		match = text.match(/^Technician "(.+)" created\.$/);
		if (match) {
			return `تم إنشاء الفني "${match[1]}".`;
		}
		match = text.match(/^Technician "(.+)" updated\.$/);
		if (match) {
			return `تم تحديث الفني "${match[1]}".`;
		}
		match = text.match(/^Technician "(.+)" soft deleted\.$/);
		if (match) {
			return `تم حذف الفني "${match[1]}" حذفًا مرنًا.`;
		}
		match = text.match(/^Supplier "(.+)" created\.$/);
		if (match) {
			return `تم إنشاء المورد "${match[1]}".`;
		}
		match = text.match(/^Supplier "(.+)" updated\.$/);
		if (match) {
			return `تم تحديث المورد "${match[1]}".`;
		}
		match = text.match(/^Supplier "(.+)" soft deleted\.$/);
		if (match) {
			return `تم حذف المورد "${match[1]}" حذفًا مرنًا.`;
		}
		match = text.match(/^Inventory category "(.+)" created\.$/);
		if (match) {
			return `تم إنشاء فئة المخزون "${match[1]}".`;
		}
		match = text.match(/^Inventory category renamed from "(.+)" to "(.+)"\.$/);
		if (match) {
			return `تمت إعادة تسمية فئة المخزون من "${match[1]}" إلى "${match[2]}".`;
		}
		match = text.match(/^Inventory category "(.+)" deleted\.$/);
		if (match) {
			return `تم حذف فئة المخزون "${match[1]}".`;
		}
		match = text.match(/^Product "(.+)" created\.$/);
		if (match) {
			return `تم إنشاء المنتج "${match[1]}".`;
		}
		match = text.match(/^Product "(.+)" updated\.$/);
		if (match) {
			return `تم تحديث المنتج "${match[1]}".`;
		}
		match = text.match(/^Product "(.+)" soft deleted\.$/);
		if (match) {
			return `تم حذف المنتج "${match[1]}" حذفًا مرنًا.`;
		}
		match = text.match(/^Price changed for "(.+)"\.$/);
		if (match) {
			return `تم تغيير السعر للمنتج "${match[1]}".`;
		}
		match = text.match(/^Stock adjusted for "(.+)" \(([-+0-9]+)\)\.$/);
		if (match) {
			return `تم تعديل مخزون "${match[1]}" بمقدار (${match[2]}).`;
		}
		match = text.match(/^Repair job "(.+)" created\.$/);
		if (match) {
			return `تم إنشاء طلب الصيانة "${match[1]}".`;
		}
		match = text.match(/^Repair "(.+)" assigned to technician\.$/);
		if (match) {
			return `تم إسناد الصيانة "${match[1]}" إلى فني.`;
		}
		match = text.match(/^Repair "(.+)" updated\.$/);
		if (match) {
			return `تم تحديث الصيانة "${match[1]}".`;
		}
		match = text.match(/^Repair "(.+)" status changed: (.+) -> (.+)\.$/);
		if (match) {
			const fromStatus = translateReportValue(
				match[2],
				t,
				uiLanguage,
				"status",
			);
			const toStatus = translateReportValue(match[3], t, uiLanguage, "status");
			return `تم تغيير حالة الصيانة "${match[1]}" من ${fromStatus} إلى ${toStatus}.`;
		}
		match = text.match(/^Repair "(.+)" marked (.+)\.$/);
		if (match) {
			const status = translateReportValue(match[2], t, uiLanguage, "status");
			return `تم تعيين الصيانة "${match[1]}" كـ ${status}.`;
		}
		match = text.match(/^Repair "(.+)" cancelled and soft deleted\.$/);
		if (match) {
			return `تم إلغاء الصيانة "${match[1]}" وحذفها حذفًا مرنًا.`;
		}
		match = text.match(/^Manual part "(.+)" added to repair "(.+)"\.$/);
		if (match) {
			return `تمت إضافة قطعة يدوية "${match[1]}" إلى الصيانة "${match[2]}".`;
		}
		match = text.match(/^Part "(.+)" added to repair "(.+)"\.$/);
		if (match) {
			return `تمت إضافة القطعة "${match[1]}" إلى الصيانة "${match[2]}".`;
		}
		match = text.match(/^Part "(.+)" removed from repair "(.+)"\.$/);
		if (match) {
			return `تمت إزالة القطعة "${match[1]}" من الصيانة "${match[2]}".`;
		}
		match = text.match(/^Photo added to repair "(.+)"\.$/);
		if (match) {
			return `تمت إضافة صورة إلى الصيانة "${match[1]}".`;
		}
		match = text.match(/^Sale "(.+)" started\.$/);
		if (match) {
			return `تم بدء البيع "${match[1]}".`;
		}
		match = text.match(/^Sale "(.+)" completed\.$/);
		if (match) {
			return `تم إكمال البيع "${match[1]}".`;
		}
		match = text.match(/^(\d+) x (.+) added to sale\.$/);
		if (match) {
			return `تمت إضافة ${match[1]} × ${match[2]} إلى عملية البيع.`;
		}
		match = text.match(/^Discount applied to sale \(([^)]+)%\)\.$/);
		if (match) {
			return `تم تطبيق خصم على عملية البيع بنسبة (${match[1]}%).`;
		}
		match = text.match(
			/^Discount exceeded configured threshold \(([^)]+)%\)\.$/,
		);
		if (match) {
			return `الخصم تجاوز الحد المسموح (${match[1]}%).`;
		}
		match = text.match(/^Payment processed via (.+)\.$/);
		if (match) {
			const method = translateReportValue(
				match[1],
				t,
				uiLanguage,
				"paymentMethod",
			);
			return `تمت معالجة الدفع عبر ${method}.`;
		}
		match = text.match(/^(\d+) loyalty points redeemed\.$/);
		if (match) {
			return `تم استبدال ${match[1]} نقطة ولاء.`;
		}
		match = text.match(/^(\d+) loyalty points earned\.$/);
		if (match) {
			return `تم كسب ${match[1]} نقطة ولاء.`;
		}
		match = text.match(/^Sale "(.+)" parked\.$/);
		if (match) {
			return `تم تعليق البيع "${match[1]}".`;
		}
		match = text.match(/^Held sale "(.+)" resumed\.$/);
		if (match) {
			return `تم استئناف البيع المعلق "${match[1]}".`;
		}
		match = text.match(/^Purchase order "(.+)" created\.$/);
		if (match) {
			return `تم إنشاء أمر الشراء "${match[1]}".`;
		}
		match = text.match(/^Stock received from (.+)\.$/);
		if (match) {
			return `تم استلام المخزون من ${match[1]}.`;
		}
		match = text.match(/^Purchase order "(.+)" marked as received\.$/);
		if (match) {
			return `تم وضع علامة "تم الاستلام" على أمر الشراء "${match[1]}".`;
		}
		match = text.match(
			/^Inventory CSV import completed: (\d+) created, (\d+) updated, (\d+) skipped\.$/,
		);
		if (match) {
			return `اكتمل استيراد CSV للمخزون: ${match[1]} تم إنشاؤها، ${match[2]} تم تحديثها، ${match[3]} تم تخطيها.`;
		}
		match = text.match(/^Invoice "(.+)" created\/linked\.$/);
		if (match) {
			return `تم إنشاء/ربط الفاتورة "${match[1]}".`;
		}
		match = text.match(/^Invoice "(.+)" updated\.$/);
		if (match) {
			return `تم تحديث الفاتورة "${match[1]}".`;
		}
		match = text.match(/^Invoice "(.+)" soft deleted\.$/);
		if (match) {
			return `تم حذف الفاتورة "${match[1]}" حذفًا مرنًا.`;
		}
		match = text.match(/^Invoice status changed to (.+)\.$/);
		if (match) {
			const status = translateReportValue(match[1], t, uiLanguage, "status");
			return `تم تغيير حالة الفاتورة إلى ${status}.`;
		}
		match = text.match(/^Expense "(.+)" created\.$/);
		if (match) {
			return `تم إنشاء المصروف "${match[1]}".`;
		}
		match = text.match(/^Expense "(.+)" updated\.$/);
		if (match) {
			return `تم تحديث المصروف "${match[1]}".`;
		}
		match = text.match(/^Expense "(.+)" soft deleted\.$/);
		if (match) {
			return `تم حذف المصروف "${match[1]}" حذفًا مرنًا.`;
		}
	}

	if (uiLanguage !== "ar") {
		return text;
	}

	const translateTokenWord = (word: string) => {
		const tokenKey = normalizeLookupKey(word);
		if (!tokenKey) {
			return word;
		}
		return (
			getTranslationValue(t, `reportTokens.${tokenKey}`) ||
			getTranslationValue(t, `reportValues.${tokenKey}`) ||
			word
		);
	};

	const translateSegment = (segment: string) =>
		segment.replace(/[A-Za-z][A-Za-z0-9_-]*/g, (word) =>
			translateTokenWord(word),
		);

	let translated = "";
	let cursor = 0;
	const quotedSegments = text.matchAll(/"[^"]*"/g);
	for (const match of quotedSegments) {
		if (match.index === undefined) {
			continue;
		}
		translated += translateSegment(text.slice(cursor, match.index));
		translated += match[0];
		cursor = match.index + match[0].length;
	}
	translated += translateSegment(text.slice(cursor));

	return translated || text;
};

const flattenValue = (
	value: unknown,
	prefix = "",
	output: Map<string, string> = new Map(),
): Map<string, string> => {
	if (Array.isArray(value)) {
		if (value.length < 1) {
			output.set(prefix || "value", "[]");
			return output;
		}
		value.forEach((entry, index) => {
			const nextPrefix = prefix ? `${prefix}[${index}]` : `[${index}]`;
			flattenValue(entry, nextPrefix, output);
		});
		return output;
	}
	if (value && typeof value === "object") {
		const entries = Object.entries(value as Record<string, unknown>);
		if (entries.length < 1) {
			output.set(prefix || "value", "{}");
			return output;
		}
		entries.forEach(([key, nested]) => {
			const nextPrefix = prefix ? `${prefix}.${key}` : key;
			flattenValue(nested, nextPrefix, output);
		});
		return output;
	}
	output.set(prefix || "value", stringifyValue(value));
	return output;
};

const buildDiffRows = (entry: AuditLogEntry | null) => {
	if (!entry) {
		return [];
	}
	const oldMap = flattenValue(entry.oldValue || {});
	const newMap = flattenValue(entry.newValue || {});
	const keys = [...new Set([...oldMap.keys(), ...newMap.keys()])].sort((a, b) =>
		a.localeCompare(b),
	);
	return keys.map((key) => {
		const oldText = oldMap.get(key) || "";
		const newText = newMap.get(key) || "";
		const changeType =
			oldText && !newText
				? "removed"
				: !oldText && newText
					? "added"
					: oldText !== newText
						? "changed"
						: "same";
		return { key, oldText, newText, changeType };
	});
};

const getActionBadgeColor = (action: string, isSuspicious: boolean) => {
	if (isSuspicious) {
		return "bg-[#ef4444]/20 text-[#f87171]";
	}
	const value = `${action || ""}`.toUpperCase();
	if (value.startsWith("USER_") || value.startsWith("SESSION_")) {
		return "bg-green-400 text-black";
	}
	if (
		value.includes("DELETED") ||
		value.includes("CANCELLED") ||
		value.includes("FAILED") ||
		value.includes("LOCKED") ||
		value.includes("REFUND")
	) {
		return "bg-[#ef4444]/20 text-[#f87171]";
	}
	if (
		value.includes("VIEWED") ||
		value.includes("PRINTED") ||
		value.includes("EXPORTED") ||
		value.includes("PDF")
	) {
		return "bg-[#3b82f6]/20 text-[#93c5fd]";
	}
	if (
		value.includes("CREATED") ||
		value.includes("COMPLETED") ||
		value.includes("RECEIVED") ||
		value.includes("ADDED")
	) {
		return "bg-[#22c55e]/20 text-[#86efac]";
	}
	return "bg-[#f59e0b]/20 text-[#fcd34d]";
};

const isScalarValue = (value: unknown) =>
	value === null ||
	value === undefined ||
	typeof value === "string" ||
	typeof value === "number" ||
	typeof value === "boolean";

const collectScalarSummary = (
	value: unknown,
	prefix = "",
	output: Array<{ key: string; value: string }> = [],
) => {
	if (output.length > 200) {
		return output;
	}
	if (isScalarValue(value)) {
		if (prefix) {
			output.push({ key: prefix, value: stringifyValue(value) });
		}
		return output;
	}
	if (Array.isArray(value)) {
		return output;
	}
	if (value && typeof value === "object") {
		for (const [key, nested] of Object.entries(
			value as Record<string, unknown>,
		)) {
			if (Array.isArray(nested)) {
				continue;
			}
			const nextPrefix = prefix ? `${prefix}.${key}` : key;
			collectScalarSummary(nested, nextPrefix, output);
		}
	}
	return output;
};

const collectTableSections = (
	value: unknown,
	prefix = "",
	output: Array<{ key: string; rows: Array<Record<string, unknown>> }> = [],
) => {
	if (Array.isArray(value)) {
		const rows = value.filter(
			(row) => row && typeof row === "object" && !Array.isArray(row),
		) as Array<Record<string, unknown>>;
		if (rows.length > 0) {
			output.push({ key: prefix || "rows", rows });
		}
		return output;
	}
	if (value && typeof value === "object") {
		for (const [key, nested] of Object.entries(
			value as Record<string, unknown>,
		)) {
			const nextPrefix = prefix ? `${prefix}.${key}` : key;
			collectTableSections(nested, nextPrefix, output);
		}
	}
	return output;
};

const KPI_PRIORITY_KEYWORDS = [
	"revenue",
	"profit",
	"cash",
	"expense",
	"cost",
	"total",
	"net",
	"gross",
	"balance",
	"margin",
	"discount",
	"refund",
	"tax",
	"transactions",
	"count",
	"jobs",
];

const KPI_EXCLUDE_KEYWORDS = [
	"id",
	"sku",
	"code",
	"phone",
	"email",
	"timestamp",
	"date",
	"time",
	"period",
];

const MONEY_KEYWORDS = [
	"revenue",
	"profit",
	"cash",
	"expense",
	"cost",
	"amount",
	"value",
	"tax",
	"balance",
	"inflow",
	"outflow",
	"price",
	"discount",
	"refund",
];

const COUNT_KEYWORDS = [
	"count",
	"quantity",
	"transactions",
	"jobs",
	"units",
	"sessions",
	"opened",
	"completed",
	"in_progress",
	"inprogress",
	"rank",
];

const PERCENT_KEYWORDS = ["percent", "margin"];
const TIME_AXIS_KEYWORDS = [
	"day",
	"date",
	"month",
	"week",
	"year",
	"hour",
	"time",
];
const BREAKDOWN_AXIS_KEYWORDS = [
	"category",
	"method",
	"cashier",
	"product",
	"customer",
	"status",
	"type",
	"name",
	"label",
];

const CHART_COLORS = ["#6366f1", "#22c55e", "#f59e0b"];
const KPI_TONE_CLASS = {
	good: "text-green-700 dark:text-green-500 text-xl",
	bad: "dark:text-red-400 text-red-700 text-xl",
	warn: "text-yellow-600 dark:text-yellow-300 text-xl",
	neutral: "text-main text-main text-xl",
} as const;
const KPI_TONE_BADGE_CLASS = {
	good: "text-sm border-[#14532d] bg-green-300 text-black dark:bg-green-500 dark:text-white",
	bad: "text-sm border-[#7f1d1d] bg-red-700 text-white dark:bg-red-500 dark:text-white",
	warn: "text-sm border-[#78350f] dark:bg-yellow-500 text-yellow-900 bg-yellow-500",
	neutral: "text-sm border-[#2a2a35] text-white bg-main ",
} as const;

const HIGHER_IS_BETTER_KEYWORDS = [
	"revenue",
	"profit",
	"inflow",
	"balance",
	"net",
	"margin",
	"completed",
	"transactions",
];
const LOWER_IS_BETTER_KEYWORDS = [
	"expense",
	"cost",
	"outflow",
	"refund",
	"discount",
	"loss",
	"risk",
];

type TableSection = { key: string; rows: Array<Record<string, unknown>> };
type ChartGranularity = "day" | "week" | "month";
type MetricUnit = "money" | "percent" | "count" | "number";
type KpiTone = keyof typeof KPI_TONE_CLASS;
type AlertLevel = "high" | "medium" | "low";
type TargetItem = {
	id: string;
	label: string;
	actual: number;
	target: number;
	unit: MetricUnit;
	higherIsBetter: boolean;
};
type RepairInsights = {
	pipeline: Array<{ label: string; count: number }>;
	openAging: Array<{ label: string; count: number }>;
	completionAging: Array<{ label: string; count: number }>;
	averageCompletionHours: number | null;
};
type CashHealthInsight = {
	openingBalance: number | null;
	closingBalance: number | null;
	totalInflows: number | null;
	totalOutflows: number | null;
	netCashFlow: number | null;
	cashIn: number | null;
	cashOut: number | null;
	status: "healthy" | "watch" | "risk";
};
type ProfitDriverRow = {
	label: string;
	profit: number;
	margin: number | null;
	revenue: number | null;
};
type InventoryHealthInsight = {
	totalSkus: number | null;
	lowStockCount: number;
	deadStockCount: number;
	lowStockValue: number | null;
	deadStockValue: number | null;
	totalInventoryCost: number | null;
	stockHealthPercent: number | null;
	status: "healthy" | "watch" | "risk";
};
type ActionItem = {
	id: string;
	priority: "high" | "medium" | "low";
	text: string;
};
type DataQualityInsight = {
	scannedRows: number;
	missingValues: number;
	unknownLabels: number;
	numericAnomalies: number;
	missingDates: number;
	score: number;
	status: "healthy" | "watch" | "risk";
};
type SummaryMetricEntry = {
	key: string;
	normalized: string;
	numeric: number | null;
};
type ReportConfig = Pick<
	AppConfig,
	| "reportThresholdCashDifferenceRiskAmount"
	| "reportThresholdExpenseRatioWatchPercent"
	| "reportThresholdExpenseRatioRiskPercent"
	| "reportThresholdLowStockRiskCount"
	| "reportThresholdDeadStockRiskCount"
	| "reportThresholdRepairBacklogInProgressCount"
	| "reportThresholdDataQualityWatchScore"
	| "reportThresholdDataQualityRiskScore"
	| "reportTargetRepairCompletionRatePercent"
	| "reportTargetNetCashFlowAmount"
	| "reportTargetRevenueAmount"
	| "reportTargetTransactionsCount"
	| "reportTargetNetProfitAmount"
>;

type ChartSection = {
	key: string;
	rows: Array<Record<string, unknown>>;
	xKey: string;
	valueKeys: string[];
	isTimeSeries: boolean;
};

const REPORT_CONFIG_DEFAULTS: ReportConfig = {
	reportThresholdCashDifferenceRiskAmount: 100,
	reportThresholdExpenseRatioWatchPercent: 45,
	reportThresholdExpenseRatioRiskPercent: 60,
	reportThresholdLowStockRiskCount: 10,
	reportThresholdDeadStockRiskCount: 5,
	reportThresholdRepairBacklogInProgressCount: 5,
	reportThresholdDataQualityWatchScore: 85,
	reportThresholdDataQualityRiskScore: 70,
	reportTargetRepairCompletionRatePercent: 75,
	reportTargetNetCashFlowAmount: 0,
	reportTargetRevenueAmount: 0,
	reportTargetTransactionsCount: 0,
	reportTargetNetProfitAmount: 0,
};

const toReportConfig = (
	config: Partial<AppConfig> | null | undefined,
): ReportConfig => ({
	reportThresholdCashDifferenceRiskAmount:
		config?.reportThresholdCashDifferenceRiskAmount ??
		REPORT_CONFIG_DEFAULTS.reportThresholdCashDifferenceRiskAmount,
	reportThresholdExpenseRatioWatchPercent:
		config?.reportThresholdExpenseRatioWatchPercent ??
		REPORT_CONFIG_DEFAULTS.reportThresholdExpenseRatioWatchPercent,
	reportThresholdExpenseRatioRiskPercent:
		config?.reportThresholdExpenseRatioRiskPercent ??
		REPORT_CONFIG_DEFAULTS.reportThresholdExpenseRatioRiskPercent,
	reportThresholdLowStockRiskCount:
		config?.reportThresholdLowStockRiskCount ??
		REPORT_CONFIG_DEFAULTS.reportThresholdLowStockRiskCount,
	reportThresholdDeadStockRiskCount:
		config?.reportThresholdDeadStockRiskCount ??
		REPORT_CONFIG_DEFAULTS.reportThresholdDeadStockRiskCount,
	reportThresholdRepairBacklogInProgressCount:
		config?.reportThresholdRepairBacklogInProgressCount ??
		REPORT_CONFIG_DEFAULTS.reportThresholdRepairBacklogInProgressCount,
	reportThresholdDataQualityWatchScore:
		config?.reportThresholdDataQualityWatchScore ??
		REPORT_CONFIG_DEFAULTS.reportThresholdDataQualityWatchScore,
	reportThresholdDataQualityRiskScore:
		config?.reportThresholdDataQualityRiskScore ??
		REPORT_CONFIG_DEFAULTS.reportThresholdDataQualityRiskScore,
	reportTargetRepairCompletionRatePercent:
		config?.reportTargetRepairCompletionRatePercent ??
		REPORT_CONFIG_DEFAULTS.reportTargetRepairCompletionRatePercent,
	reportTargetNetCashFlowAmount:
		config?.reportTargetNetCashFlowAmount ??
		REPORT_CONFIG_DEFAULTS.reportTargetNetCashFlowAmount,
	reportTargetRevenueAmount:
		config?.reportTargetRevenueAmount ??
		REPORT_CONFIG_DEFAULTS.reportTargetRevenueAmount,
	reportTargetTransactionsCount:
		config?.reportTargetTransactionsCount ??
		REPORT_CONFIG_DEFAULTS.reportTargetTransactionsCount,
	reportTargetNetProfitAmount:
		config?.reportTargetNetProfitAmount ??
		REPORT_CONFIG_DEFAULTS.reportTargetNetProfitAmount,
});

const hasAnyKeyword = (value: string, keywords: string[]) =>
	keywords.some((keyword) => value.includes(keyword));

const parseNumericValue = (value: unknown): number | null => {
	if (typeof value === "number" && Number.isFinite(value)) {
		return value;
	}
	if (typeof value !== "string") {
		return null;
	}
	const normalized = value
		.replace(/,/g, "")
		.replace(/[^\d.-]/g, "")
		.trim();
	if (
		!normalized ||
		normalized === "-" ||
		normalized === "." ||
		normalized === "-."
	) {
		return null;
	}
	const parsed = Number.parseFloat(normalized);
	return Number.isFinite(parsed) ? parsed : null;
};

const isTimeAxisKey = (key: string, rows: Array<Record<string, unknown>>) => {
	const normalized = normalizeLookupKey(key);
	if (hasAnyKeyword(normalized, TIME_AXIS_KEYWORDS)) {
		return true;
	}
	const sample = rows.slice(0, 10);
	return sample.some((row) => {
		const raw = row[key];
		return typeof raw === "string" && looksLikeDateValue(raw.trim());
	});
};

const isCountLikeField = (fieldKey: string) =>
	hasAnyKeyword(normalizeLookupKey(fieldKey), COUNT_KEYWORDS);

const isPercentLikeField = (fieldKey: string) =>
	hasAnyKeyword(normalizeLookupKey(fieldKey), PERCENT_KEYWORDS);

const isMoneyLikeField = (fieldKey: string) => {
	const normalized = normalizeLookupKey(fieldKey);
	return (
		hasAnyKeyword(normalized, MONEY_KEYWORDS) &&
		!isCountLikeField(fieldKey) &&
		!isPercentLikeField(fieldKey)
	);
};

const scoreKpiField = (fieldKey: string, numericValue: number | null) => {
	if (numericValue === null) {
		return -999;
	}
	const normalized = normalizeLookupKey(fieldKey);
	let score = 0;
	if (Math.abs(numericValue) > 0) {
		score += 1;
	}
	if (hasAnyKeyword(normalized, KPI_PRIORITY_KEYWORDS)) {
		score += 4;
	}
	if (hasAnyKeyword(normalized, PERCENT_KEYWORDS)) {
		score += 2;
	}
	if (hasAnyKeyword(normalized, KPI_EXCLUDE_KEYWORDS)) {
		score -= 6;
	}
	if (normalized.startsWith("header") || normalized.startsWith("period")) {
		score -= 4;
	}
	return score;
};

const getNumericColumnKeys = (
	rows: Array<Record<string, unknown>>,
	keys: string[],
) =>
	keys.filter((key) => {
		const normalized = normalizeLookupKey(key);
		if (
			normalized === "id" ||
			normalized.endsWith("_id") ||
			normalized === "rank" ||
			normalized.endsWith("_rank")
		) {
			return false;
		}
		const sample = rows.slice(0, 24);
		const numericCount = sample.reduce((count, row) => {
			return parseNumericValue(row[key]) !== null ? count + 1 : count;
		}, 0);
		return numericCount >= Math.max(1, Math.ceil(sample.length * 0.35));
	});

const getAxisScore = (key: string, rows: Array<Record<string, unknown>>) => {
	const normalized = normalizeLookupKey(key);
	let score = 0;
	if (isTimeAxisKey(key, rows)) {
		score += 8;
	}
	if (hasAnyKeyword(normalized, BREAKDOWN_AXIS_KEYWORDS)) {
		score += 4;
	}
	if (normalized.includes("name") || normalized.includes("label")) {
		score += 2;
	}
	return score;
};

const buildChartSection = (section: TableSection): ChartSection | null => {
	const rows = section.rows.slice(0, 120);
	const sample = rows[0];
	if (!sample) {
		return null;
	}
	const keys = Object.keys(sample).slice(0, 12);
	if (keys.length < 2) {
		return null;
	}
	const numericKeys = getNumericColumnKeys(rows, keys).slice(0, 3);
	if (numericKeys.length < 1) {
		return null;
	}
	const axisCandidates = keys.filter((key) => !numericKeys.includes(key));
	const xKey =
		axisCandidates.sort(
			(a, b) => getAxisScore(b, rows) - getAxisScore(a, rows),
		)[0] || keys[0];
	const chartRows = rows.map((row) => {
		const nextRow: Record<string, unknown> = { ...row };
		for (const key of numericKeys) {
			nextRow[key] = parseNumericValue(row[key]);
		}
		return nextRow;
	});
	return {
		key: section.key,
		rows: chartRows,
		xKey,
		valueKeys: numericKeys,
		isTimeSeries: isTimeAxisKey(xKey, chartRows),
	};
};

const toDateValue = (value: unknown): Date | null => {
	if (typeof value !== "string") {
		return null;
	}
	const text = value.trim();
	if (!text) {
		return null;
	}
	if (/^\d{2}:\d{2}$/.test(text)) {
		return null;
	}
	const candidate = text.includes("T")
		? new Date(text)
		: text.includes(" ")
			? new Date(text.replace(" ", "T"))
			: new Date(`${text}T00:00:00`);
	return Number.isNaN(candidate.getTime()) ? null : candidate;
};

const detectChartGranularity = (
	fromDate: string,
	toDate: string,
): ChartGranularity => {
	const from = new Date(`${fromDate}T00:00:00`);
	const to = new Date(`${toDate}T00:00:00`);
	if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
		return "day";
	}
	const totalDays = Math.max(1, differenceInCalendarDays(to, from) + 1);
	if (totalDays > 120) {
		return "month";
	}
	if (totalDays > 31) {
		return "week";
	}
	return "day";
};

const formatChartDateLabel = (
	date: Date,
	granularity: ChartGranularity,
	uiLanguage: UiLanguage,
) => {
	const locale = uiLanguage === "ar" ? "ar-EG" : "en-US";
	const options: Intl.DateTimeFormatOptions =
		granularity === "month"
			? { month: "short", year: "numeric" }
			: { month: "short", day: "numeric" };
	return new Intl.DateTimeFormat(locale, options).format(date);
};

const normalizeChartRows = (
	section: ChartSection,
	granularity: ChartGranularity,
	uiLanguage: UiLanguage,
) => {
	if (!section.isTimeSeries) {
		return section.rows;
	}
	const buckets = new Map<
		string,
		{
			date: Date;
			row: Record<string, unknown>;
			percentCounts: Record<string, number>;
		}
	>();
	let validDateCount = 0;

	for (const row of section.rows) {
		const rawDate = row[section.xKey];
		const date = toDateValue(rawDate);
		if (!date) {
			continue;
		}
		validDateCount += 1;
		const bucketDate =
			granularity === "month"
				? startOfMonth(date)
				: granularity === "week"
					? startOfWeek(date, { weekStartsOn: 1 })
					: new Date(date.getFullYear(), date.getMonth(), date.getDate());
		const bucketKey = format(bucketDate, "yyyy-MM-dd");
		const existing = buckets.get(bucketKey) || {
			date: bucketDate,
			row: {
				[section.xKey]: formatChartDateLabel(
					bucketDate,
					granularity,
					uiLanguage,
				),
				...Object.fromEntries(section.valueKeys.map((key) => [key, 0])),
			},
			percentCounts: {},
		};

		for (const valueKey of section.valueKeys) {
			const numericValue = parseNumericValue(row[valueKey]);
			if (numericValue === null) {
				continue;
			}
			const current = parseNumericValue(existing.row[valueKey]) || 0;
			existing.row[valueKey] = current + numericValue;
			if (isPercentLikeField(valueKey)) {
				existing.percentCounts[valueKey] =
					(existing.percentCounts[valueKey] || 0) + 1;
			}
		}
		buckets.set(bucketKey, existing);
	}

	if (validDateCount < Math.max(2, Math.ceil(section.rows.length * 0.5))) {
		return section.rows;
	}

	return [...buckets.values()]
		.sort((a, b) => a.date.getTime() - b.date.getTime())
		.map((bucket) => {
			const normalized = { ...bucket.row };
			for (const valueKey of section.valueKeys) {
				if (!isPercentLikeField(valueKey)) {
					continue;
				}
				const count = bucket.percentCounts[valueKey] || 0;
				if (count > 0) {
					const total = parseNumericValue(normalized[valueKey]) || 0;
					normalized[valueKey] = total / count;
				}
			}
			return normalized;
		});
};

const getMetricUnit = (fieldKey: string): MetricUnit => {
	if (isPercentLikeField(fieldKey)) {
		return "percent";
	}
	if (isMoneyLikeField(fieldKey)) {
		return "money";
	}
	if (isCountLikeField(fieldKey)) {
		return "count";
	}
	return "number";
};

const getKpiTone = (fieldKey: string, numericValue: number | null): KpiTone => {
	if (numericValue === null || Math.abs(numericValue) < 0.000001) {
		return "neutral";
	}
	const normalized = normalizeLookupKey(fieldKey);
	if (hasAnyKeyword(normalized, LOWER_IS_BETTER_KEYWORDS)) {
		return numericValue > 0 ? "warn" : "good";
	}
	if (hasAnyKeyword(normalized, HIGHER_IS_BETTER_KEYWORDS)) {
		return numericValue > 0 ? "good" : "bad";
	}
	return numericValue < 0 ? "bad" : "neutral";
};

const toNumberSafe = (value: unknown, fallback = 0) =>
	parseNumericValue(value) ?? fallback;

const statusText = (value: unknown) => normalizeLookupKey(`${value || ""}`);

const isRepairCompletedStatus = (value: unknown) => {
	const status = statusText(value);
	return (
		status.includes("delivered") ||
		status.includes("completed") ||
		status.includes("closed")
	);
};

const isRepairOpenStatus = (value: unknown) => {
	const status = statusText(value);
	return (
		status.includes("received") ||
		status.includes("diagnosing") ||
		status.includes("waiting_parts") ||
		status.includes("in_repair") ||
		status.includes("in_progress") ||
		status.includes("open")
	);
};

const getAgingBucket = (hours: number) => {
	if (hours <= 24) {
		return "lt24";
	}
	if (hours <= 72) {
		return "lt72";
	}
	return "gt72";
};

const findMetricByKeywordSets = (
	entries: SummaryMetricEntry[],
	keywordSets: string[][],
) => {
	for (const keywords of keywordSets) {
		const match = entries.find(
			(entry) =>
				entry.numeric !== null &&
				keywords.every((keyword) => entry.normalized.includes(keyword)),
		);
		if (match) {
			return match;
		}
	}
	return null;
};

const valueByCandidateKeys = (
	record: Record<string, unknown> | null | undefined,
	keys: string[],
) => {
	if (!record) {
		return null;
	}
	for (const key of keys) {
		if (key in record) {
			const value = record[key];
			if (value !== undefined) {
				return value;
			}
		}
	}
	return null;
};

type FinancialTabKey =
	| "daily-sales-summary"
	| "weekly-report"
	| "monthly-profit-loss"
	| "income-statement"
	| "cash-flow"
	| "sales-detail"
	| "product-performance"
	| "repair-jobs-financial"
	| "tax-report"
	| "inventory-valuation"
	| "expense-report"
	| "supplier-purchasing"
	| "supplier-debits"
	| "customer-revenue"
	| "cashier-shift"
	| "yearly-summary";

type ReportTabKey = FinancialTabKey | "audit-log" | "cashier-activity";

const TAB_DEFS: Array<{
	key: FinancialTabKey;
	labelKey: string;
	roles: UserRole[];
}> = [
	{
		key: "daily-sales-summary",
		labelKey: "reportsTabs.dailySummary",
		roles: ["ADMIN", "CASHIER"],
	},
	{ key: "weekly-report", labelKey: "reportsTabs.weekly", roles: ["ADMIN"] },
	{
		key: "monthly-profit-loss",
		labelKey: "reportsTabs.monthlyPl",
		roles: ["ADMIN"],
	},
	{
		key: "income-statement",
		labelKey: "reportsTabs.incomeStatement",
		roles: ["ADMIN"],
	},
	{ key: "cash-flow", labelKey: "reportsTabs.cashFlow", roles: ["ADMIN"] },
	{
		key: "sales-detail",
		labelKey: "reportsTabs.salesLedger",
		roles: ["ADMIN"],
	},
	{
		key: "product-performance",
		labelKey: "reportsTabs.productPerformance",
		roles: ["ADMIN"],
	},
	{
		key: "repair-jobs-financial",
		labelKey: "reportsTabs.repairsFinancial",
		roles: ["ADMIN", "TECHNICIAN"],
	},
	{ key: "tax-report", labelKey: "reportsTabs.tax", roles: ["ADMIN"] },
	{
		key: "inventory-valuation",
		labelKey: "reportsTabs.inventoryValuation",
		roles: ["ADMIN"],
	},
	{ key: "expense-report", labelKey: "reportsTabs.expenses", roles: ["ADMIN"] },
	{
		key: "supplier-purchasing",
		labelKey: "reportsTabs.supplierPurchasing",
		roles: ["ADMIN"],
	},
	{
		key: "supplier-debits",
		labelKey: "reportsTabs.supplierDebits",
		roles: ["ADMIN"],
	},
	{
		key: "customer-revenue",
		labelKey: "reportsTabs.customerRevenue",
		roles: ["ADMIN"],
	},
	{
		key: "cashier-shift",
		labelKey: "reportsTabs.cashierShift",
		roles: ["ADMIN", "CASHIER"],
	},
	{
		key: "yearly-summary",
		labelKey: "reportsTabs.yearlySummary",
		roles: ["ADMIN"],
	},
];

const PERIOD_FOCUSED_FINANCIAL_TABS = new Set<FinancialTabKey>([
	"daily-sales-summary",
	"weekly-report",
	"monthly-profit-loss",
	"yearly-summary",
]);

function ReportsPage() {
	const { t, uiLanguage } = useLang();
	const {
		setReportRange,
		reportRange,
		setReportTab,
		reportTab,
		reportData,
		dashboard,
	} = useOperationsStore(
		useShallow((state) => ({
			setReportRange: state.setReportRange,
			reportRange: state.reportRange,
			setReportTab: state.setReportTab,
			reportTab: state.reportTab,
			reportData: state.reportData,
			dashboard: state.dashboard,
		})),
	);

	const { exportReport, toNumber, api, currentUser, money, refreshBootstrap } =
		useAppActionsStore(
			useShallow((state) => ({
				exportReport: state.actions.exportReport,
				toNumber: state.actions.toNumber,
				api: state.actions.api,
				currentUser: state.actions.currentUser,
				money: state.actions.money,
				refreshBootstrap: state.actions.refreshBootstrap,
			})),
		);

	const [auditFilters, setAuditFilters] = useState({
		from: reportRange.from,
		to: reportRange.to,
		userId: "",
		module: "",
		action: "",
		search: "",
		page: 1,
		pageSize: 25,
	});
	const [auditResult, setAuditResult] =
		useState<ApiListResult<AuditLogEntry>>(emptyAuditResult);
	const [auditSummary, setAuditSummary] = useState<AuditLogSummary | null>(
		null,
	);
	const [auditOptions, setAuditOptions] = useState<{
		users: Array<{ userId: number; userName: string; userRole: string }>;
		modules: string[];
		actions: string[];
	}>({ users: [], modules: [], actions: [] });
	const [selectedAuditLog, setSelectedAuditLog] =
		useState<AuditLogEntry | null>(null);
	const [cashierRows, setCashierRows] = useState<CashierActivityRow[]>([]);
	const [cashierLoading, setCashierLoading] = useState(false);
	const [showDetailedTables, setShowDetailedTables] = useState(false);
	const [isAdvancedReportsOpen, setIsAdvancedReportsOpen] = useState(false);
	const [reportConfig, setReportConfig] = useState<ReportConfig>(
		REPORT_CONFIG_DEFAULTS,
	);
	const smartSyncInitializedRef = useRef(false);
	const previousTabRef = useRef<ReportTabKey | null>(null);

	const role = (currentUser?.role || "CASHIER") as UserRole;
	const visibleFinancialTabs = TAB_DEFS.filter((tab) =>
		tab.roles.includes(role),
	);
	const advancedFinancialTabs = visibleFinancialTabs.filter(
		(tab) => !PERIOD_FOCUSED_FINANCIAL_TABS.has(tab.key),
	);
	const preferredSimpleFinancialTab =
		visibleFinancialTabs.find((tab) => tab.key === "monthly-profit-loss")
			?.key ||
		visibleFinancialTabs.find((tab) => tab.key === "daily-sales-summary")
			?.key ||
		visibleFinancialTabs[0]?.key ||
		null;

	useEffect(() => {
		let active = true;
		void api.appConfig
			.get()
			.then((payload: AppConfig) => {
				if (!active) {
					return;
				}
				setReportConfig(toReportConfig(payload));
			})
			.catch(() => {
				if (!active) {
					return;
				}
				setReportConfig(REPORT_CONFIG_DEFAULTS);
			});
		return () => {
			active = false;
		};
	}, [api]);

	// Refresh dashboard data each time the Reports page mounts so that
	// today's revenue/profit figures are always up-to-date.
	useEffect(() => {
		if (typeof refreshBootstrap === "function") {
			void (refreshBootstrap as () => Promise<void>)();
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	useEffect(() => {
		if (reportTab !== "audit-log" || !api?.audit?.getLogs) {
			return;
		}
		let cancelled = false;
		const load = async () => {
			const [logs, summary, options] = await Promise.all([
				api.audit.getLogs(auditFilters),
				api.audit.getSummary(),
				api.audit.getFilters(),
			]);
			if (cancelled) {
				return;
			}
			setAuditResult(logs);
			setAuditSummary(summary);
			setAuditOptions(options);
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, [
		auditFilters.action,
		auditFilters.from,
		auditFilters.module,
		auditFilters.page,
		auditFilters.pageSize,
		auditFilters.search,
		auditFilters.to,
		auditFilters.userId,
		api,
		reportTab,
	]);

	useEffect(() => {
		if (reportTab !== "cashier-activity" || !api?.audit?.getCashierActivity) {
			return;
		}
		let cancelled = false;
		setCashierLoading(true);
		void api.audit
			.getCashierActivity()
			.then((payload: { rows: CashierActivityRow[] }) => {
				if (!cancelled) {
					setCashierRows(payload.rows || []);
				}
			})
			.finally(() => {
				if (!cancelled) {
					setCashierLoading(false);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [api, reportTab]);

	const auditDiffRows = useMemo(
		() => buildDiffRows(selectedAuditLog),
		[selectedAuditLog],
	);

	const summaryItems = useMemo(
		() => collectScalarSummary(reportData).slice(0, 200),
		[reportData],
	);
	const tableSections = useMemo(
		() => collectTableSections(reportData).slice(0, 6),
		[reportData],
	);
	const summaryMetricEntries = useMemo(
		() =>
			summaryItems.map((item) => ({
				key: item.key,
				normalized: normalizeLookupKey(item.key),
				numeric: parseNumericValue(item.value),
			})),
		[summaryItems],
	);
	const overviewSnapshot = useMemo(() => {
		const rawData = (reportData || {}) as any;
		const dash = (dashboard || {}) as any;

		const findSummaryMetric = (keywords: string[]) => {
			if (!summaryMetricEntries || summaryMetricEntries.length === 0) return null;
			for (const keyword of keywords) {
				for (const metric of summaryMetricEntries) {
					if (metric.numeric === null || metric.numeric === undefined) {
						continue;
					}
					const norm = metric.normalized || "";
					if (
						norm === keyword ||
						norm.endsWith(`_${keyword}`) ||
						norm.includes(keyword)
					) {
						return metric.numeric;
					}
				}
			}
			return null;
		};

		const summaryProfit =
			rawData?.topRow?.todayProfit ??
			rawData?.salesOverview?.grossProfit ??
			rawData?.netProfit ??
			findSummaryMetric([
				"net_profit",
				"today_profit",
				"gross_profit",
				"profit",
			]);

		const dashboardTodayProfit =
			dash?.topRow?.todayProfit === undefined
				? null
				: toNumberSafe(dash.topRow.todayProfit, 0);

		const rawProfit = summaryProfit ?? dashboardTodayProfit ?? 0;
		const summaryLoss =
			rawData?.netLoss ??
			findSummaryMetric(["net_loss", "total_loss", "loss"]);

		const profit = rawProfit > 0 ? rawProfit : 0;
		const loss =
			rawProfit < 0 ? Math.abs(rawProfit) : Math.max(0, summaryLoss ?? 0);

		const dashboardExpenseSeries = dash?.middleRow?.expensesThisMonthVsLastMonth || [];
		const dashboardExpenses = Array.isArray(dashboardExpenseSeries)
			? dashboardExpenseSeries.reduce(
					(sum: number, row: any) => sum + toNumberSafe(row?.thisMonth, 0),
					0,
				)
			: 0;

		const summaryExpenses =
			rawData?.operatingExpenses?.totalOperatingExpenses ??
			rawData?.expenses ??
			findSummaryMetric([
				"total_operating_expenses",
				"total_expenses",
				"operating_expenses",
				"expenses",
				"expense",
			]);

		const expenses =
			summaryExpenses !== null && summaryExpenses !== undefined
				? Math.max(0, toNumberSafe(summaryExpenses, 0))
				: dashboardExpenses > 0
					? dashboardExpenses
					: 0;

		const summaryRevenue =
			rawData?.topRow?.todayRevenue ??
			rawData?.salesOverview?.totalRevenueIncludingRepairs ??
			rawData?.salesOverview?.netRevenue ??
			rawData?.income?.netRevenue ??
			findSummaryMetric([
				"total_revenue_including_repairs",
				"total_revenue",
				"net_revenue",
				"gross_revenue",
				"revenue",
			]);

		const dashRevenue =
			dash?.topRow?.todayRevenue !== undefined
				? toNumberSafe(dash.topRow.todayRevenue, 0)
				: 0;

		// Prefer reportData revenue when it's a positive number from a real report.
		// Fall back to the live dashboard value if reportData has no revenue or returns 0
		// (e.g. when viewing a non-revenue tab or when the report period has no data yet).
		const reportRevenue =
			summaryRevenue !== null && summaryRevenue !== undefined
				? toNumberSafe(summaryRevenue, 0)
				: null;

		const revenue =
			reportRevenue !== null && reportRevenue > 0
				? reportRevenue
				: dashRevenue > 0
					? dashRevenue
					: Math.max(0, reportRevenue ?? 0);

		const summaryTransactions =
			rawData?.topRow?.todayTransactions ??
			rawData?.salesOverview?.transactionsCount ??
			rawData?.salesOverview?.totalTransactionsIncludingRepairs ??
			findSummaryMetric([
				"total_transactions_including_repairs",
				"transactions_count",
				"transactions",
				"sales_count",
				"orders_count",
			]);

		const transactions =
			summaryTransactions !== null && summaryTransactions !== undefined
				? Math.max(0, toNumberSafe(summaryTransactions, 0))
				: dash?.topRow?.todayTransactions !== undefined
					? Math.max(0, toNumberSafe(dash.topRow.todayTransactions, 0))
					: 0;

		const inventoryValueCost =
			findSummaryMetric([
				"total_inventory_value_cost",
				"inventory_value_cost",
			]) ??
			dash?.totalInventoryValueCost ??
			0;

		const inventoryValueRetail =
			findSummaryMetric([
				"total_inventory_value_retail",
				"inventory_value_retail",
			]) ??
			dash?.totalInventoryValueRetail ??
			0;

		return {
			profit,
			loss,
			expenses,
			revenue,
			transactions,
			inventoryValueCost,
			inventoryValueRetail,
		};
	}, [dashboard, reportData, summaryMetricEntries]);
	const reportThresholdCashDifferenceRiskAmount = Math.max(
		0,
		toNumberSafe(
			reportConfig.reportThresholdCashDifferenceRiskAmount,
			toNumberSafe(
				REPORT_CONFIG_DEFAULTS.reportThresholdCashDifferenceRiskAmount,
				100,
			),
		),
	);
	const reportThresholdExpenseRatioWatchPercent = Math.max(
		0,
		Math.min(
			100,
			toNumberSafe(
				reportConfig.reportThresholdExpenseRatioWatchPercent,
				toNumberSafe(
					REPORT_CONFIG_DEFAULTS.reportThresholdExpenseRatioWatchPercent,
					45,
				),
			),
		),
	);
	const reportThresholdExpenseRatioRiskPercent = Math.max(
		reportThresholdExpenseRatioWatchPercent,
		Math.min(
			100,
			toNumberSafe(
				reportConfig.reportThresholdExpenseRatioRiskPercent,
				toNumberSafe(
					REPORT_CONFIG_DEFAULTS.reportThresholdExpenseRatioRiskPercent,
					60,
				),
			),
		),
	);
	const reportThresholdLowStockRiskCount = Math.max(
		0,
		Math.round(
			toNumberSafe(
				reportConfig.reportThresholdLowStockRiskCount,
				toNumberSafe(
					REPORT_CONFIG_DEFAULTS.reportThresholdLowStockRiskCount,
					10,
				),
			),
		),
	);
	const reportThresholdDeadStockRiskCount = Math.max(
		0,
		Math.round(
			toNumberSafe(
				reportConfig.reportThresholdDeadStockRiskCount,
				toNumberSafe(
					REPORT_CONFIG_DEFAULTS.reportThresholdDeadStockRiskCount,
					5,
				),
			),
		),
	);
	const reportThresholdRepairBacklogInProgressCount = Math.max(
		0,
		Math.round(
			toNumberSafe(
				reportConfig.reportThresholdRepairBacklogInProgressCount,
				toNumberSafe(
					REPORT_CONFIG_DEFAULTS.reportThresholdRepairBacklogInProgressCount,
					5,
				),
			),
		),
	);
	const reportThresholdDataQualityWatchScore = Math.max(
		0,
		Math.min(
			100,
			toNumberSafe(
				reportConfig.reportThresholdDataQualityWatchScore,
				toNumberSafe(
					REPORT_CONFIG_DEFAULTS.reportThresholdDataQualityWatchScore,
					85,
				),
			),
		),
	);
	const reportThresholdDataQualityRiskScore = Math.max(
		0,
		Math.min(
			reportThresholdDataQualityWatchScore,
			toNumberSafe(
				reportConfig.reportThresholdDataQualityRiskScore,
				toNumberSafe(
					REPORT_CONFIG_DEFAULTS.reportThresholdDataQualityRiskScore,
					70,
				),
			),
		),
	);
	const reportTargetRepairCompletionRatePercent = Math.max(
		0,
		Math.min(
			100,
			toNumberSafe(
				reportConfig.reportTargetRepairCompletionRatePercent,
				toNumberSafe(
					REPORT_CONFIG_DEFAULTS.reportTargetRepairCompletionRatePercent,
					75,
				),
			),
		),
	);
	const reportTargetNetCashFlowAmount = toNumberSafe(
		reportConfig.reportTargetNetCashFlowAmount,
		toNumberSafe(REPORT_CONFIG_DEFAULTS.reportTargetNetCashFlowAmount, 0),
	);
	const reportTargetRevenueAmount = Math.max(
		0,
		toNumberSafe(
			reportConfig.reportTargetRevenueAmount,
			toNumberSafe(REPORT_CONFIG_DEFAULTS.reportTargetRevenueAmount, 0),
		),
	);
	const reportTargetTransactionsCount = Math.max(
		0,
		Math.round(
			toNumberSafe(
				reportConfig.reportTargetTransactionsCount,
				toNumberSafe(REPORT_CONFIG_DEFAULTS.reportTargetTransactionsCount, 0),
			),
		),
	);
	const reportTargetNetProfitAmount = toNumberSafe(
		reportConfig.reportTargetNetProfitAmount,
		toNumberSafe(REPORT_CONFIG_DEFAULTS.reportTargetNetProfitAmount, 0),
	);

	const businessAlerts = useMemo(() => {
		const label = (en: string, ar: string) => (uiLanguage === "ar" ? ar : en);
		const alerts: Array<{
			id: string;
			level: AlertLevel;
			title: string;
			description: string;
		}> = [];
		const addAlert = (
			id: string,
			level: AlertLevel,
			title: string,
			description: string,
		) => {
			if (alerts.some((alert) => alert.id === id)) {
				return;
			}
			alerts.push({ id, level, title, description });
		};

		const cashDifference = findMetricByKeywordSets(summaryMetricEntries, [
			["cash", "difference"],
		])?.numeric;
		if (
			cashDifference !== null &&
			cashDifference !== undefined &&
			Math.abs(cashDifference) >= 0.01
		) {
			addAlert(
				"cash-difference",
				Math.abs(cashDifference) >= reportThresholdCashDifferenceRiskAmount
					? "high"
					: "medium",
				label("Cash register mismatch", "عدم تطابق في الكاش"),
				label(
					`Difference detected: ${money(cashDifference)}.`,
					`تم رصد فرق: ${money(cashDifference)}.`,
				),
			);
		}

		const lowStockCount = findMetricByKeywordSets(summaryMetricEntries, [
			["low", "stock", "count"],
			["low", "stock", "items", "count"],
			["low", "stock", "alerts", "count"],
		])?.numeric;
		if ((lowStockCount || 0) > 0) {
			addAlert(
				"low-stock",
				toNumberSafe(lowStockCount, 0) >= reportThresholdLowStockRiskCount &&
					reportThresholdLowStockRiskCount > 0
					? "high"
					: "medium",
				label("Low stock risk", "خطر نفاد مخزون"),
				label(
					`${toNumberSafe(lowStockCount, 0).toLocaleString()} items need restock.`,
					`${toNumberSafe(lowStockCount, 0).toLocaleString()} عناصر تحتاج إعادة طلب.`,
				),
			);
		}

		const deadStockCount = findMetricByKeywordSets(summaryMetricEntries, [
			["dead", "stock", "count"],
			["dead", "stock", "items", "count"],
		])?.numeric;
		if ((deadStockCount || 0) > 0) {
			addAlert(
				"dead-stock",
				toNumberSafe(deadStockCount, 0) >= reportThresholdDeadStockRiskCount &&
					reportThresholdDeadStockRiskCount > 0
					? "high"
					: "medium",
				label("Dead stock detected", "مخزون راكد"),
				label(
					`${toNumberSafe(deadStockCount, 0).toLocaleString()} items are not moving.`,
					`${toNumberSafe(deadStockCount, 0).toLocaleString()} عناصر غير متحركة.`,
				),
			);
		}

		const negativeMarginCount = findMetricByKeywordSets(summaryMetricEntries, [
			["negative", "margin", "count"],
		])?.numeric;
		if ((negativeMarginCount || 0) > 0) {
			addAlert(
				"negative-margin",
				"high",
				label("Negative margin products", "منتجات بهامش سلبي"),
				label(
					`${toNumberSafe(negativeMarginCount, 0).toLocaleString()} products are sold below cost.`,
					`${toNumberSafe(negativeMarginCount, 0).toLocaleString()} منتجات تُباع أقل من التكلفة.`,
				),
			);
		}

		const expensesRatio = findMetricByKeywordSets(summaryMetricEntries, [
			["expenses", "to", "revenue", "ratio", "percent"],
		])?.numeric;
		if (expensesRatio !== null && expensesRatio !== undefined) {
			if (expensesRatio > reportThresholdExpenseRatioRiskPercent) {
				addAlert(
					"expense-ratio-high",
					"high",
					label("Expense ratio is high", "نسبة المصروفات مرتفعة"),
					label(
						`Expenses are ${expensesRatio.toFixed(2)}% of revenue.`,
						`المصروفات تمثل ${expensesRatio.toFixed(2)}% من الإيراد.`,
					),
				);
			} else if (expensesRatio > reportThresholdExpenseRatioWatchPercent) {
				addAlert(
					"expense-ratio-medium",
					"medium",
					label("Expense ratio needs attention", "نسبة المصروفات تحتاج متابعة"),
					label(
						`Expenses are ${expensesRatio.toFixed(2)}% of revenue.`,
						`المصروفات تمثل ${expensesRatio.toFixed(2)}% من الإيراد.`,
					),
				);
			}
		}

		const netCashFlow = findMetricByKeywordSets(summaryMetricEntries, [
			["net", "cash", "flow"],
		])?.numeric;
		if (
			netCashFlow !== null &&
			netCashFlow !== undefined &&
			netCashFlow < reportTargetNetCashFlowAmount
		) {
			addAlert(
				"net-cash-negative",
				netCashFlow < 0 ? "high" : "medium",
				label("Cash flow below target", "التدفق النقدي أقل من الهدف"),
				label(
					`Net cash flow is ${money(netCashFlow)} (target ${money(reportTargetNetCashFlowAmount)}).`,
					`صافي التدفق النقدي ${money(netCashFlow)} (الهدف ${money(reportTargetNetCashFlowAmount)}).`,
				),
			);
		}

		const inProgressJobs = findMetricByKeywordSets(summaryMetricEntries, [
			["jobs", "in", "progress"],
		])?.numeric;
		const completedJobs = findMetricByKeywordSets(summaryMetricEntries, [
			["jobs", "completed"],
			["total", "jobs", "completed"],
		])?.numeric;
		if (
			(inProgressJobs || 0) >= reportThresholdRepairBacklogInProgressCount &&
			(inProgressJobs || 0) > toNumberSafe(completedJobs, 0)
		) {
			addAlert(
				"repair-backlog",
				"medium",
				label("Repair backlog rising", "تراكم في الإصلاحات"),
				label(
					`In-progress repairs (${toNumberSafe(inProgressJobs, 0)}) exceed completed (${toNumberSafe(completedJobs, 0)}).`,
					`الإصلاحات قيد التنفيذ (${toNumberSafe(inProgressJobs, 0)}) أعلى من المكتملة (${toNumberSafe(completedJobs, 0)}).`,
				),
			);
		}

		return alerts.slice(0, 6);
	}, [
		money,
		reportTargetNetCashFlowAmount,
		reportThresholdCashDifferenceRiskAmount,
		reportThresholdDeadStockRiskCount,
		reportThresholdExpenseRatioRiskPercent,
		reportThresholdExpenseRatioWatchPercent,
		reportThresholdLowStockRiskCount,
		reportThresholdRepairBacklogInProgressCount,
		summaryMetricEntries,
		uiLanguage,
	]);

	const targetItems = useMemo(() => {
		const label = (en: string, ar: string) => (uiLanguage === "ar" ? ar : en);
		const items: TargetItem[] = [];
		const addItem = (item: TargetItem) => {
			if (items.some((existing) => existing.id === item.id)) {
				return;
			}
			if (!Number.isFinite(item.actual) || !Number.isFinite(item.target)) {
				return;
			}
			items.push(item);
		};
		const payload = (reportData || {}) as any;
		const summary = payload?.summary || {};
		const revenueActual =
			parseNumericValue(
				payload?.dailySummary?.salesOverview?.totalRevenueIncludingRepairs ??
					payload?.dailySummary?.salesOverview?.netRevenue ??
					payload?.monthOverMonthComparison?.thisMonth?.revenue ??
					payload?.annualTotals?.revenue ??
					summary?.totalRevenueIncludingRepairs ??
					summary?.netRevenue,
			) ??
			findMetricByKeywordSets(summaryMetricEntries, [
				["total", "revenue", "including", "repairs"],
				["total", "revenue"],
				["net", "revenue"],
			])?.numeric ??
			null;
		const transactionsActual =
			parseNumericValue(
				payload?.dailySummary?.salesOverview
					?.totalTransactionsIncludingRepairs ??
					payload?.dailySummary?.salesOverview?.transactionsCount ??
					summary?.transactionsCount ??
					summary?.totalTransactions,
			) ??
			findMetricByKeywordSets(summaryMetricEntries, [
				["total", "transactions"],
				["transactions", "count"],
			])?.numeric ??
			null;
		const netProfitActual =
			parseNumericValue(
				payload?.monthOverMonthComparison?.thisMonth?.netProfit ??
					payload?.annualTotals?.netProfit ??
					summary?.netProfit,
			) ??
			findMetricByKeywordSets(summaryMetricEntries, [["net", "profit"]])
				?.numeric ??
			null;
		const netCashFlowActual =
			parseNumericValue(summary?.netCashFlow) ??
			findMetricByKeywordSets(summaryMetricEntries, [["net", "cash", "flow"]])
				?.numeric ??
			null;
		const totalJobs = toNumberSafe(summary?.totalJobs, 0);
		const totalJobsCompleted = toNumberSafe(
			summary?.totalJobsCompleted ?? summary?.completedJobs,
			0,
		);
		const completionRateActual =
			totalJobs > 0 ? (totalJobsCompleted / totalJobs) * 100 : null;

		if (revenueActual !== null && reportTargetRevenueAmount > 0) {
			addItem({
				id: "target-revenue",
				label: label("Revenue target", "هدف الإيراد"),
				actual: revenueActual,
				target: reportTargetRevenueAmount,
				unit: "money",
				higherIsBetter: true,
			});
		}
		if (transactionsActual !== null && reportTargetTransactionsCount > 0) {
			addItem({
				id: "target-transactions",
				label: label("Transactions target", "هدف المعاملات"),
				actual: transactionsActual,
				target: reportTargetTransactionsCount,
				unit: "count",
				higherIsBetter: true,
			});
		}
		if (netProfitActual !== null) {
			addItem({
				id: "target-net-profit",
				label: label("Net profit target", "هدف صافي الربح"),
				actual: netProfitActual,
				target: reportTargetNetProfitAmount,
				unit: "money",
				higherIsBetter: true,
			});
		}
		if (netCashFlowActual !== null) {
			addItem({
				id: "target-net-cash-flow",
				label: label("Net cash flow target", "هدف صافي التدفق النقدي"),
				actual: netCashFlowActual,
				target: reportTargetNetCashFlowAmount,
				unit: "money",
				higherIsBetter: true,
			});
		}
		if (completionRateActual !== null) {
			addItem({
				id: "target-repair-completion",
				label: label(
					"Repair completion rate target",
					"هدف نسبة إكمال الإصلاحات",
				),
				actual: completionRateActual,
				target: reportTargetRepairCompletionRatePercent,
				unit: "percent",
				higherIsBetter: true,
			});
		}

		return items.slice(0, 5);
	}, [
		reportData,
		reportTargetNetCashFlowAmount,
		reportTargetNetProfitAmount,
		reportTargetRepairCompletionRatePercent,
		reportTargetRevenueAmount,
		reportTargetTransactionsCount,
		summaryMetricEntries,
		uiLanguage,
	]);

	const repairInsights = useMemo((): RepairInsights | null => {
		const payload = (reportData || {}) as any;
		const nowMs = Date.now();
		const rows = Array.isArray(payload?.rows)
			? payload.rows.filter((row: unknown) => row && typeof row === "object")
			: [];

		let opened = 0;
		let inProgress = 0;
		let completed = 0;
		if (payload?.repairsSummary) {
			opened = toNumberSafe(payload.repairsSummary.jobsOpened);
			inProgress = toNumberSafe(payload.repairsSummary.jobsInProgress);
			completed = toNumberSafe(payload.repairsSummary.jobsCompleted);
		}
		if (payload?.repairJobsOpenedVsCompleted) {
			opened = Math.max(
				opened,
				toNumberSafe(payload.repairJobsOpenedVsCompleted.opened),
			);
			completed = Math.max(
				completed,
				toNumberSafe(payload.repairJobsOpenedVsCompleted.completed),
			);
		}
		if (payload?.summary?.totalJobs !== undefined) {
			const totalJobs = toNumberSafe(payload.summary.totalJobs);
			const totalJobsCompleted = toNumberSafe(
				payload.summary.totalJobsCompleted ?? payload.summary.completedJobs,
			);
			completed = Math.max(completed, totalJobsCompleted);
			inProgress = Math.max(
				inProgress,
				Math.max(0, totalJobs - totalJobsCompleted),
			);
			opened = Math.max(opened, totalJobs);
		}
		if (rows.length > 0) {
			let openCounter = 0;
			let inProgressCounter = 0;
			let completedCounter = 0;
			for (const row of rows as Array<Record<string, unknown>>) {
				if (!("status" in row)) {
					continue;
				}
				const status = row.status;
				if (isRepairCompletedStatus(status)) {
					completedCounter += 1;
				} else if (isRepairOpenStatus(status)) {
					inProgressCounter += 1;
					openCounter += 1;
				}
			}
			opened = Math.max(opened, openCounter);
			inProgress = Math.max(inProgress, inProgressCounter);
			completed = Math.max(completed, completedCounter);
		}

		const openAgingCount = { lt24: 0, lt72: 0, gt72: 0 };
		const completionAgingCount = { lt24: 0, lt72: 0, gt72: 0 };
		for (const row of rows as Array<Record<string, unknown>>) {
			const status = row.status;
			const openedAt = row.openedAt || row.receivedAt || row.createdAt;
			const completedAt = row.completedAt || row.deliveredAt;
			const explicitCompletionHours = parseNumericValue(row.completionHours);

			if (explicitCompletionHours !== null && explicitCompletionHours >= 0) {
				const key = getAgingBucket(
					explicitCompletionHours,
				) as keyof typeof completionAgingCount;
				completionAgingCount[key] += 1;
			} else if (openedAt && completedAt) {
				const openDate = toDateValue(openedAt);
				const closeDate = toDateValue(completedAt);
				if (openDate && closeDate) {
					const hours =
						(closeDate.getTime() - openDate.getTime()) / (1000 * 60 * 60);
					if (Number.isFinite(hours) && hours >= 0) {
						const key = getAgingBucket(
							hours,
						) as keyof typeof completionAgingCount;
						completionAgingCount[key] += 1;
					}
				}
			}

			if (!isRepairCompletedStatus(status) && openedAt) {
				const openDate = toDateValue(openedAt);
				if (openDate) {
					const ageHours = (nowMs - openDate.getTime()) / (1000 * 60 * 60);
					if (Number.isFinite(ageHours) && ageHours >= 0) {
						const key = getAgingBucket(ageHours) as keyof typeof openAgingCount;
						openAgingCount[key] += 1;
					}
				}
			}
		}

		const averageCompletionHours =
			parseNumericValue(payload?.summary?.averageJobCompletionTimeHours) ??
			parseNumericValue(payload?.summary?.averageCompletionTimeHours) ??
			null;

		const hasPipeline = opened > 0 || inProgress > 0 || completed > 0;
		const hasAging =
			openAgingCount.lt24 +
				openAgingCount.lt72 +
				openAgingCount.gt72 +
				completionAgingCount.lt24 +
				completionAgingCount.lt72 +
				completionAgingCount.gt72 >
			0;
		if (!hasPipeline && !hasAging && averageCompletionHours === null) {
			return null;
		}

		return {
			pipeline: [
				{ label: "Opened", count: opened },
				{ label: "In Progress", count: inProgress },
				{ label: "Completed", count: completed },
			],
			openAging: [
				{ label: "<=24h", count: openAgingCount.lt24 },
				{ label: "24-72h", count: openAgingCount.lt72 },
				{ label: ">72h", count: openAgingCount.gt72 },
			],
			completionAging: [
				{ label: "<=24h", count: completionAgingCount.lt24 },
				{ label: "24-72h", count: completionAgingCount.lt72 },
				{ label: ">72h", count: completionAgingCount.gt72 },
			],
			averageCompletionHours,
		};
	}, [reportData]);

	const cashHealthInsight = useMemo((): CashHealthInsight | null => {
		const payload = (reportData || {}) as any;
		const summary = payload?.summary || {};
		const openingBalance =
			parseNumericValue(summary.openingBalance) ??
			parseNumericValue(summary.openingFloat) ??
			findMetricByKeywordSets(summaryMetricEntries, [
				["opening", "balance"],
				["opening", "float"],
			])?.numeric ??
			null;
		const closingBalance =
			parseNumericValue(summary.closingBalance) ??
			parseNumericValue(summary.actualCashCounted) ??
			parseNumericValue(summary.actualClose) ??
			findMetricByKeywordSets(summaryMetricEntries, [
				["closing", "balance"],
				["actual", "cash", "counted"],
			])?.numeric ??
			null;
		const totalInflows =
			parseNumericValue(summary.totalInflows) ??
			parseNumericValue(summary.cashIn) ??
			findMetricByKeywordSets(summaryMetricEntries, [
				["total", "inflows"],
				["cash", "in"],
			])?.numeric ??
			null;
		const totalOutflows =
			parseNumericValue(summary.totalOutflows) ??
			parseNumericValue(summary.cashOut) ??
			findMetricByKeywordSets(summaryMetricEntries, [
				["total", "outflows"],
				["cash", "out"],
			])?.numeric ??
			null;
		const netCashFlow =
			parseNumericValue(summary.netCashFlow) ??
			(totalInflows !== null && totalOutflows !== null
				? totalInflows - totalOutflows
				: null) ??
			findMetricByKeywordSets(summaryMetricEntries, [["net", "cash", "flow"]])
				?.numeric ??
			null;
		const cashIn =
			parseNumericValue(payload?.paymentMethodFlow?.cashIn) ??
			parseNumericValue(summary.cashIn) ??
			null;
		const cashOut =
			parseNumericValue(payload?.paymentMethodFlow?.cashOut) ??
			parseNumericValue(summary.cashOut) ??
			null;

		const hasAnyMetric = [
			openingBalance,
			closingBalance,
			totalInflows,
			totalOutflows,
			netCashFlow,
			cashIn,
			cashOut,
		].some((value) => value !== null);
		if (!hasAnyMetric) {
			return null;
		}

		let status: CashHealthInsight["status"] = "healthy";
		if (
			(netCashFlow !== null && netCashFlow < 0) ||
			(closingBalance !== null && closingBalance < 0) ||
			(totalInflows !== null &&
				totalOutflows !== null &&
				totalInflows > 0 &&
				totalOutflows / totalInflows > 1.05)
		) {
			status = "risk";
		} else if (
			(totalInflows !== null &&
				totalOutflows !== null &&
				totalInflows > 0 &&
				totalOutflows / totalInflows >= 0.9) ||
			(netCashFlow !== null && netCashFlow <= 0)
		) {
			status = "watch";
		}

		return {
			openingBalance,
			closingBalance,
			totalInflows,
			totalOutflows,
			netCashFlow,
			cashIn,
			cashOut,
			status,
		};
	}, [reportData, summaryMetricEntries]);

	const profitDrivers = useMemo(() => {
		const payload = (reportData || {}) as any;
		const baseRows = Array.isArray(payload?.rows)
			? payload.rows.filter((row: unknown) => row && typeof row === "object")
			: [];
		if (baseRows.length < 1) {
			return null;
		}
		const collected: ProfitDriverRow[] = [];
		for (const rawRow of baseRows as Array<Record<string, unknown>>) {
			const row = rawRow || {};
			const profit = parseNumericValue(
				valueByCandidateKeys(row, [
					"grossProfit",
					"profit",
					"netProfit",
					"gross_profit",
					"net_profit",
				]),
			);
			const margin = parseNumericValue(
				valueByCandidateKeys(row, [
					"marginPercent",
					"margin",
					"margin_percent",
				]),
			);
			const revenue = parseNumericValue(
				valueByCandidateKeys(row, [
					"revenue",
					"totalRevenue",
					"totalCharged",
					"total",
					"netRevenue",
				]),
			);
			if (profit === null && margin === null) {
				continue;
			}
			const labelSource = valueByCandidateKeys(row, [
				"product",
				"productName",
				"category",
				"technician",
				"customer",
				"ticketNumber",
				"invoiceNumber",
				"cashier",
				"sku",
			]);
			const label = `${labelSource || "-"}`.trim() || "-";
			collected.push({
				label,
				profit: profit ?? 0,
				margin,
				revenue,
			});
		}

		if (collected.length < 1) {
			return null;
		}
		const topPositive = [...collected]
			.filter((row) => row.profit > 0)
			.sort((a, b) => b.profit - a.profit)
			.slice(0, 3);
		const profitLeaks = [...collected]
			.filter(
				(row) => row.profit < 0 || (row.margin !== null && row.margin < 0),
			)
			.sort((a, b) => {
				const aScore = a.profit;
				const bScore = b.profit;
				if (aScore !== bScore) {
					return aScore - bScore;
				}
				return (a.margin || 0) - (b.margin || 0);
			})
			.slice(0, 3);

		return {
			topPositive,
			profitLeaks,
		};
	}, [reportData]);

	const inventoryHealthInsight = useMemo((): InventoryHealthInsight | null => {
		const payload = (reportData || {}) as any;
		const summary = payload?.summary || {};

		const totalSkus =
			parseNumericValue(summary.totalSkus) ??
			findMetricByKeywordSets(summaryMetricEntries, [["total", "skus"]])
				?.numeric ??
			null;
		const lowStockCount = toNumberSafe(
			summary.lowStockItemsCount ??
				findMetricByKeywordSets(summaryMetricEntries, [
					["low", "stock", "items", "count"],
					["low", "stock", "count"],
				])?.numeric,
			0,
		);
		const deadStockCount = toNumberSafe(
			summary.deadStockItemsCount ??
				findMetricByKeywordSets(summaryMetricEntries, [
					["dead", "stock", "items", "count"],
					["dead", "stock", "count"],
				])?.numeric,
			0,
		);
		const lowStockValue =
			parseNumericValue(summary.lowStockItemsValue) ??
			findMetricByKeywordSets(summaryMetricEntries, [
				["low", "stock", "items", "value"],
			])?.numeric ??
			null;
		const deadStockValue =
			parseNumericValue(summary.deadStockItemsValue) ??
			findMetricByKeywordSets(summaryMetricEntries, [
				["dead", "stock", "items", "value"],
			])?.numeric ??
			null;
		const totalInventoryCost =
			parseNumericValue(summary.totalInventoryValueCost) ??
			findMetricByKeywordSets(summaryMetricEntries, [
				["total", "inventory", "value", "cost"],
			])?.numeric ??
			null;

		const hasAny =
			totalSkus !== null ||
			lowStockCount > 0 ||
			deadStockCount > 0 ||
			lowStockValue !== null ||
			deadStockValue !== null ||
			totalInventoryCost !== null;
		if (!hasAny) {
			return null;
		}

		const stockHealthPercent =
			totalSkus && totalSkus > 0
				? Math.max(
						0,
						((totalSkus - lowStockCount - deadStockCount) / totalSkus) * 100,
					)
				: null;
		let status: InventoryHealthInsight["status"] = "healthy";
		if (
			(reportThresholdDeadStockRiskCount > 0 &&
				deadStockCount >= reportThresholdDeadStockRiskCount) ||
			(reportThresholdLowStockRiskCount > 0 &&
				lowStockCount >= reportThresholdLowStockRiskCount)
		) {
			status = "risk";
		} else if (
			lowStockCount > 0 ||
			(stockHealthPercent !== null && stockHealthPercent < 85)
		) {
			status = "watch";
		}

		return {
			totalSkus,
			lowStockCount,
			deadStockCount,
			lowStockValue,
			deadStockValue,
			totalInventoryCost,
			stockHealthPercent,
			status,
		};
	}, [
		reportData,
		reportThresholdDeadStockRiskCount,
		reportThresholdLowStockRiskCount,
		summaryMetricEntries,
	]);

	const dataQualityInsight = useMemo((): DataQualityInsight | null => {
		const sections = tableSections.slice(0, 6);
		if (sections.length < 1) {
			return null;
		}
		let scannedRows = 0;
		let missingValues = 0;
		let unknownLabels = 0;
		let numericAnomalies = 0;
		let missingDates = 0;

		for (const section of sections) {
			for (const row of section.rows.slice(0, 100)) {
				scannedRows += 1;
				for (const [rawKey, rawValue] of Object.entries(row)) {
					const key = normalizeLookupKey(rawKey);
					const textValue = `${rawValue ?? ""}`.trim();
					const missing =
						rawValue === null ||
						rawValue === undefined ||
						textValue === "" ||
						textValue === "-";
					if (missing && !key.endsWith("id") && key !== "id") {
						missingValues += 1;
					}
					if (
						!missing &&
						(typeof rawValue === "string" || typeof rawValue === "number") &&
						["unknown", "unassigned", "n_a", "na"].some(
							(token) => normalizeLookupKey(textValue) === token,
						)
					) {
						unknownLabels += 1;
					}
					if (
						hasAnyKeyword(key, [
							"cost",
							"price",
							"amount",
							"revenue",
							"profit",
						]) &&
						parseNumericValue(rawValue) !== null &&
						(parseNumericValue(rawValue) || 0) < 0
					) {
						numericAnomalies += 1;
					}
					if (
						isDateField(key) &&
						(rawValue === null ||
							rawValue === undefined ||
							`${rawValue}`.trim() === "" ||
							`${rawValue}`.trim() === "-")
					) {
						missingDates += 1;
					}
				}
			}
		}

		if (scannedRows < 1) {
			return null;
		}
		const weightedIssues =
			missingValues +
			unknownLabels * 1.5 +
			numericAnomalies * 2 +
			missingDates * 1.5;
		const score = Math.max(
			0,
			100 - (weightedIssues / Math.max(1, scannedRows * 4)) * 100,
		);
		let status: DataQualityInsight["status"] = "healthy";
		if (score < reportThresholdDataQualityRiskScore || numericAnomalies >= 3) {
			status = "risk";
		} else if (
			score < reportThresholdDataQualityWatchScore ||
			missingValues > 20
		) {
			status = "watch";
		}
		return {
			scannedRows,
			missingValues,
			unknownLabels,
			numericAnomalies,
			missingDates,
			score: Math.round(score * 10) / 10,
			status,
		};
	}, [
		reportThresholdDataQualityRiskScore,
		reportThresholdDataQualityWatchScore,
		tableSections,
	]);

	const actionQueue = useMemo(() => {
		const actions: ActionItem[] = [];
		const addAction = (action: ActionItem) => {
			if (actions.some((existing) => existing.id === action.id)) {
				return;
			}
			actions.push(action);
		};

		for (const alert of businessAlerts) {
			addAction({
				id: `alert-${alert.id}`,
				priority:
					alert.level === "high"
						? "high"
						: alert.level === "medium"
							? "medium"
							: "low",
				text: alert.title,
			});
		}
		if (cashHealthInsight?.status === "risk") {
			addAction({
				id: "cash-health-risk",
				priority: "high",
				text:
					cashHealthInsight.netCashFlow !== null &&
					cashHealthInsight.netCashFlow < 0
						? "Review outgoing cash and cut avoidable spending."
						: "Investigate cash balance trend and reconcile payment flows.",
			});
		}
		if ((inventoryHealthInsight?.lowStockCount || 0) > 0) {
			addAction({
				id: "inventory-restock",
				priority:
					(inventoryHealthInsight?.lowStockCount || 0) >=
					reportThresholdLowStockRiskCount
						? "high"
						: "medium",
				text: `Create restock list for ${inventoryHealthInsight?.lowStockCount || 0} low-stock items.`,
			});
		}
		if ((inventoryHealthInsight?.deadStockCount || 0) > 0) {
			addAction({
				id: "inventory-dead-stock",
				priority: "medium",
				text: `Run discount/bundle plan for ${inventoryHealthInsight?.deadStockCount || 0} dead-stock items.`,
			});
		}
		if ((profitDrivers?.profitLeaks.length || 0) > 0) {
			addAction({
				id: "profit-leaks",
				priority: "high",
				text: `Fix pricing/cost issues for ${profitDrivers?.profitLeaks.length || 0} loss-making drivers.`,
			});
		}
		if (
			repairInsights &&
			repairInsights.openAging.some(
				(bucket) => bucket.label === ">72h" && bucket.count > 0,
			)
		) {
			addAction({
				id: "repair-aging",
				priority: "high",
				text: "Escalate repairs open for more than 72h.",
			});
		}
		if (dataQualityInsight?.status === "risk") {
			addAction({
				id: "data-quality-risk",
				priority: "medium",
				text: "Clean missing/invalid report records before key decisions.",
			});
		}

		const priorityOrder = { high: 0, medium: 1, low: 2 };
		return actions
			.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority])
			.slice(0, 5);
	}, [
		businessAlerts,
		cashHealthInsight,
		dataQualityInsight,
		inventoryHealthInsight,
		profitDrivers,
		reportThresholdLowStockRiskCount,
		repairInsights,
	]);

	const kpiItems = useMemo(() => {
		const scored = summaryItems
			.map((item) => {
				const numericValue = parseNumericValue(item.value);
				return {
					...item,
					numericValue,
					score: scoreKpiField(item.key, numericValue),
				};
			})
			.sort((a, b) => {
				if (b.score !== a.score) {
					return b.score - a.score;
				}
				return Math.abs(b.numericValue || 0) - Math.abs(a.numericValue || 0);
			});

		const strongMatches = scored.filter(
			(item) => item.numericValue !== null && item.score > 0,
		);
		if (strongMatches.length > 0) {
			return strongMatches.slice(0, 6);
		}
		return scored.filter((item) => item.numericValue !== null).slice(0, 6);
	}, [summaryItems]);

	const chartSections = useMemo(
		() =>
			tableSections
				.map((section) => buildChartSection(section))
				.filter((section): section is ChartSection => Boolean(section)),
		[tableSections],
	);

	const primaryChartSection = useMemo(
		() =>
			chartSections.find((section) => section.isTimeSeries) ||
			chartSections[0] ||
			null,
		[chartSections],
	);

	const breakdownChartSection = useMemo(() => {
		if (chartSections.length < 1) {
			return null;
		}
		const preferred = chartSections.find(
			(section) =>
				section.key !== primaryChartSection?.key && !section.isTimeSeries,
		);
		if (preferred) {
			return preferred;
		}
		const secondary = chartSections.find(
			(section) => section.key !== primaryChartSection?.key,
		);
		return secondary || primaryChartSection;
	}, [chartSections, primaryChartSection]);

	const chartGranularity = useMemo(
		() => detectChartGranularity(reportRange.from, reportRange.to),
		[reportRange.from, reportRange.to],
	);

	const primaryChartRows = useMemo(() => {
		if (!primaryChartSection) {
			return [];
		}
		return normalizeChartRows(
			primaryChartSection,
			chartGranularity,
			uiLanguage,
		).slice(0, 120);
	}, [chartGranularity, primaryChartSection, uiLanguage]);

	const breakdownChartRows = useMemo(() => {
		if (!breakdownChartSection) {
			return [];
		}
		return normalizeChartRows(
			breakdownChartSection,
			chartGranularity,
			uiLanguage,
		).slice(0, 24);
	}, [breakdownChartSection, chartGranularity, uiLanguage]);

	const availableTabList: Array<{ key: ReportTabKey; label: string }> = [
		...visibleFinancialTabs.map((tab) => ({
			key: tab.key as ReportTabKey,
			label: t(tab.labelKey),
		})),
		...(role === "ADMIN"
			? [
					{
						key: "audit-log" as ReportTabKey,
						label: t("reportsTabs.activityLog"),
					},
					{
						key: "cashier-activity" as ReportTabKey,
						label: t("reportsTabs.cashierActivity"),
					},
				]
			: []),
	];
	const advancedTabList: Array<{ key: ReportTabKey; label: string }> = [
		...advancedFinancialTabs.map((tab) => ({
			key: tab.key as ReportTabKey,
			label: t(tab.labelKey),
		})),
		...(role === "ADMIN"
			? [
					{
						key: "audit-log" as ReportTabKey,
						label: t("reportsTabs.activityLog"),
					},
					{
						key: "cashier-activity" as ReportTabKey,
						label: t("reportsTabs.cashierActivity"),
					},
				]
			: []),
	];

	useEffect(() => {
		if (
			availableTabList.some((tab) => tab.key === (reportTab as ReportTabKey))
		) {
			return;
		}
		if (availableTabList.length > 0) {
			setReportTab(availableTabList[0].key as any);
		}
	}, [availableTabList, reportTab, setReportTab]);

	useEffect(() => {
		setShowDetailedTables(false);
	}, [reportTab, reportRange.from, reportRange.to]);

	useEffect(() => {
		if (reportTab === "audit-log" || reportTab === "cashier-activity") {
			setIsAdvancedReportsOpen(true);
		}
	}, [reportTab]);

	useEffect(() => {
		if (isAdvancedReportsOpen || !preferredSimpleFinancialTab) {
			return;
		}
		if (reportTab === "audit-log" || reportTab === "cashier-activity") {
			return;
		}
		if (reportTab !== preferredSimpleFinancialTab) {
			setReportTab(preferredSimpleFinancialTab as any);
		}
	}, [
		isAdvancedReportsOpen,
		preferredSimpleFinancialTab,
		reportTab,
		setReportTab,
	]);

	const fromDateLabel = t("reports.fromDate");
	const toDateLabel = t("reports.toDate");
	type PresetRangeKey = "today" | "week" | "month" | "year";
	const getSmartPresetForTab = (tab: ReportTabKey): PresetRangeKey => {
		if (tab === "daily-sales-summary") {
			return "today";
		}
		if (
			tab === "weekly-report" ||
			tab === "audit-log" ||
			tab === "cashier-activity"
		) {
			return "week";
		}
		if (tab === "yearly-summary") {
			return "year";
		}
		return "month";
	};
	const getPresetRange = (presetKey: PresetRangeKey) => {
		const now = new Date();
		let from = format(now, "yyyy-MM-dd");
		const to = format(now, "yyyy-MM-dd");
		if (presetKey === "week") {
			const start = new Date(now);
			start.setDate(now.getDate() - 6);
			from = format(start, "yyyy-MM-dd");
		}
		if (presetKey === "month") {
			from = format(
				new Date(now.getFullYear(), now.getMonth(), 1),
				"yyyy-MM-dd",
			);
		}
		if (presetKey === "year") {
			from = format(new Date(now.getFullYear(), 0, 1), "yyyy-MM-dd");
		}
		return { from, to };
	};
	const uiText = (en: string, ar: string) => (uiLanguage === "ar" ? ar : en);
	const isAuditLogTab = reportTab === "audit-log";
	const isCashierActivityTab = reportTab === "cashier-activity";
	const isSimpleOverviewMode =
		!isAdvancedReportsOpen && !isAuditLogTab && !isCashierActivityTab;
	const granularityLabel =
		uiLanguage === "ar"
			? chartGranularity === "month"
				? "شهري"
				: chartGranularity === "week"
					? "أسبوعي"
					: "يومي"
			: chartGranularity === "month"
				? "Monthly"
				: chartGranularity === "week"
					? "Weekly"
					: "Daily";
	const metricLocale = uiLanguage === "ar" ? "ar-EG" : "en-US";
	const currencyUnitLabel =
		money(0)
			.replace(/[\d\s.,-]/g, "")
			.trim() || "EGP";
	const formatMetricValue = (numericValue: number, fieldKey: string) => {
		const unit = getMetricUnit(fieldKey);
		if (unit === "money") {
			return money(numericValue);
		}
		if (unit === "percent") {
			return `${numericValue.toFixed(2)}%`;
		}
		if (unit === "count") {
			return numericValue.toLocaleString(metricLocale, {
				maximumFractionDigits: 0,
			});
		}
		return numericValue.toLocaleString(metricLocale, {
			maximumFractionDigits: 2,
		});
	};
	const getMetricUnitLabel = (fieldKey: string) => {
		const unit = getMetricUnit(fieldKey);
		if (unit === "money") {
			return currencyUnitLabel;
		}
		if (unit === "percent") {
			return "%";
		}
		if (unit === "count") {
			return "#";
		}
		return uiLanguage === "ar" ? "قيمة" : "Value";
	};
	const formatAxisLabel = (value: unknown, maxLength = 16) => {
		const label = `${value ?? ""}`;
		if (label.length <= maxLength) {
			return label;
		}
		return `${label.slice(0, maxLength)}...`;
	};
	const formatAxisMetricTick = (value: unknown) => {
		const numeric = parseNumericValue(value);
		if (numeric === null) {
			return `${value ?? ""}`;
		}
		const absValue = Math.abs(numeric);
		if (absValue >= 1_000_000) {
			return `${(numeric / 1_000_000).toFixed(1)}M`;
		}
		if (absValue >= 1_000) {
			return `${(numeric / 1_000).toFixed(1)}k`;
		}
		return numeric.toLocaleString(metricLocale, { maximumFractionDigits: 0 });
	};
	const localizePipelineLabel = (labelValue: string) => {
		const normalized = normalizeLookupKey(labelValue);
		if (normalized.includes("opened")) {
			return uiText("Opened", "مفتوح");
		}
		if (normalized.includes("in_progress") || normalized.includes("progress")) {
			return uiText("In Progress", "قيد التنفيذ");
		}
		if (normalized.includes("completed")) {
			return uiText("Completed", "مكتمل");
		}
		return labelValue;
	};
	const localizeAgingLabel = (labelValue: string) => {
		if (labelValue === "<=24h") {
			return uiText("<=24h", "<=24 ساعة");
		}
		if (labelValue === "24-72h") {
			return uiText("24-72h", "24-72 ساعة");
		}
		if (labelValue === ">72h") {
			return uiText(">72h", ">72 ساعة");
		}
		return labelValue;
	};
	const formatChartMetricValue = (value: unknown, fieldKey: string) => {
		const numeric = parseNumericValue(value);
		if (numeric === null) {
			return `${value ?? "-"}`;
		}
		return formatMetricValue(numeric, fieldKey);
	};
	const chartTooltipFormatter = (value: unknown, name: unknown, item: any) => {
		const fieldKey =
			(typeof item?.dataKey === "string" && item.dataKey) ||
			(typeof name === "string" && name) ||
			"";
		return [
			formatChartMetricValue(value, fieldKey),
			translateReportFieldLabel(fieldKey, t, uiLanguage),
		];
	};
	const formatValueByUnit = (value: number, unit: MetricUnit) => {
		if (unit === "money") {
			return money(value);
		}
		if (unit === "percent") {
			return `${value.toFixed(2)}%`;
		}
		if (unit === "count") {
			return value.toLocaleString(metricLocale, { maximumFractionDigits: 0 });
		}
		return value.toLocaleString(metricLocale, { maximumFractionDigits: 2 });
	};
	const getTargetVariance = (item: TargetItem) => {
		const variance = item.actual - item.target;
		const good = item.higherIsBetter ? variance >= 0 : variance <= 0;
		return { variance, good };
	};
	const getAlertToneClass = (level: AlertLevel) => {
		if (level === "high") {
			return "border-[#7f1d1d] bg-[#7f1d1d]/25 text-[#fecaca]";
		}
		if (level === "medium") {
			return "border-[#78350f] bg-[#78350f]/25 text-[#fde68a]";
		}
		return "border-[#1f2937] bg-[#1f2937]/40 text-[#cbd5e1]";
	};
	const getHealthToneClass = (status: "healthy" | "watch" | "risk") => {
		if (status === "risk") {
			return "border-[#7f1d1d] bg-[#7f1d1d]/20 text-[#fecaca]";
		}
		if (status === "watch") {
			return "border-[#78350f] bg-[#78350f]/20 text-[#fde68a]";
		}
		return "border-[#14532d] bg-[#14532d]/20 text-[#bbf7d0]";
	};
	const getActionPriorityClass = (priority: "high" | "medium" | "low") => {
		if (priority === "high") {
			return "border-[#7f1d1d] bg-[#7f1d1d]/25 text-[#fecaca]";
		}
		if (priority === "medium") {
			return "border-[#78350f] bg-[#78350f]/25 text-[#fde68a]";
		}
		return "border-[#1f2937] bg-[#1f2937]/40 text-[#cbd5e1]";
	};

	useEffect(() => {
		const nextTab = reportTab as ReportTabKey;
		if (!smartSyncInitializedRef.current) {
			smartSyncInitializedRef.current = true;
			previousTabRef.current = nextTab;
			return;
		}
		if (nextTab === "audit-log" || nextTab === "cashier-activity") {
			previousTabRef.current = nextTab;
			return;
		}
		const previousTab = previousTabRef.current;
		previousTabRef.current = nextTab;
		if (!previousTab) {
			return;
		}
		const previousSmartKey = getSmartPresetForTab(previousTab);
		const previousSmartRange = getPresetRange(previousSmartKey);
		const isUsingPreviousSmartRange =
			reportRange.from === previousSmartRange.from &&
			reportRange.to === previousSmartRange.to;
		if (!isUsingPreviousSmartRange) {
			return;
		}
		const nextSmartKey = getSmartPresetForTab(nextTab);
		const nextSmartRange = getPresetRange(nextSmartKey);
		if (
			reportRange.from === nextSmartRange.from &&
			reportRange.to === nextSmartRange.to
		) {
			return;
		}
		setReportRange(nextSmartRange);
	}, [reportRange.from, reportRange.to, reportTab, setReportRange]);

	const activeFrom =
		reportTab === "audit-log" ? auditFilters.from : reportRange.from;
	const activeTo = reportTab === "audit-log" ? auditFilters.to : reportRange.to;
	const activePeriodLabel =
		activeFrom === activeTo ? activeFrom : `${activeFrom} -> ${activeTo}`;

	return (
		<div className="space-y-4 animate-page">
			<div className="flex flex-wrap items-end gap-2">
				<div className="flex flex-wrap items-center gap-2">
					<span className="text-md flex justify-center gap-2 px-10 pl-4 font-bold text-black dark:text-white">
						<CalendarDays />
						{uiText("Period", "الفترة")}
						{" :"}
					</span>
					{[
						{ key: "today", label: t("reports.today") },
						{ key: "week", label: t("reports.thisWeek") },
						{ key: "month", label: t("reports.thisMonth") },
						{ key: "year", label: t("reports.thisYear") },
					].map((preset) => {
						const nextRange = getPresetRange(preset.key as PresetRangeKey);
						const isActive =
							activeFrom === nextRange.from && activeTo === nextRange.to;
						return (
							<button
								key={preset.key}
								type="button"
								onClick={() => {
									if (isAuditLogTab) {
										setAuditFilters((prev) => ({
											...prev,
											from: nextRange.from,
											to: nextRange.to,
											page: 1,
										}));
									} else {
										setReportRange(nextRange);
									}
								}}
								className={cn(
									"rounded-md border px-2 py-1 text-xs transition-colors",
									isActive
										? "border-[#6366f1] bg-[#6366f1] text-white dark:border-yellow-400 dark:bg-yellow-400 dark:text-black"
										: "border-[#2a2a35] bg-white dark:bg-main-black",
								)}
							>
								{preset.label}
							</button>
						);
					})}
					<button
						type="button"
						onClick={() => setIsAdvancedReportsOpen((current) => !current)}
						className={cn(
							"rounded-md border px-3 py-1 text-xs",
							isAdvancedReportsOpen
								? "border-main bg-main/15 text-main"
								: "border-[#22c55e] bg-green-400/15 dark:text-green-300 text-green-900",
						)}
					>
						{isAdvancedReportsOpen
							? uiText("Simple Overview", "عرض مبسط")
							: uiText("Advanced Reports", "تقارير متقدمة")}
					</button>
				</div>
				{isAdvancedReportsOpen && !isAuditLogTab ? (
					<>
						<label className="flex flex-col gap-1 text-md text-[#9ca3af]">
							<span>{fromDateLabel}</span>
							<input
								aria-label={fromDateLabel}
								type="date"
								value={reportRange.from}
								onChange={(event) =>
									setReportRange((prev: any) => ({
										...prev,
										from: event.target.value,
									}))
								}
								className="rounded-md border border-[#2a2a35] bg-white dark:bg-main-black px-2 py-1 text-xs"
							/>
						</label>
						<label className="flex flex-col gap-1 text-md text-[#9ca3af]">
							<span>{toDateLabel}</span>
							<input
								aria-label={toDateLabel}
								type="date"
								value={reportRange.to}
								onChange={(event) =>
									setReportRange((prev: any) => ({
										...prev,
										to: event.target.value,
									}))
								}
								className="rounded-md border border-[#2a2a35] bg-white dark:bg-main-black px-2 py-1 text-xs"
							/>
						</label>
					</>
				) : null}
				<div className="ml-auto flex flex-wrap gap-2">
					{isAuditLogTab ? (
						<button
							type="button"
							onClick={() => void api?.audit?.exportCsv?.(auditFilters)}
							className="rounded-md border border-[#2a2a35] bg-white dark:bg-main-black px-3 py-1 text-xs"
						>
							{t("common.exportCsv")}
						</button>
					) : isCashierActivityTab ? null : (
						<>
							<button
								type="button"
								onClick={() => exportReport("pdf")}
								className="rounded-md border border-[#2a2a35] bg-white dark:bg-main-black px-3 py-1 text-xs"
							>
								{t("common.exportPdf")}
							</button>
							<button
								type="button"
								onClick={() => exportReport("csv")}
								className="rounded-md border border-[#2a2a35] bg-white dark:bg-main-black px-3 py-1 text-xs"
							>
								{t("common.exportCsv")}
							</button>
						</>
					)}
				</div>
			</div>

			{isAdvancedReportsOpen ? (
				<div className="w-fit rounded-xl overflow-hidden my-14">
					<div className="flex flex-wrap w-fit! gap-0 justify-center items-center">
						{advancedTabList.map((tab) => (
							<button
								key={tab.key}
								type="button"
								onClick={() => setReportTab(tab.key as any)}
								className={cn(
									"rounded-none border-1! border-main/30 dark:border-yellow-400/10 min-w-55 px-3 py-3 text-xs bg-white dark:bg-main-black",
									reportTab === tab.key
										? "bg-main text-white dark:bg-yellow-400 dark:text-black"
										: " ",
								)}
							>
								{tab.label}
							</button>
						))}
					</div>
				</div>
			) : null}

			<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
				{reportTab === "audit-log" ? (
					<div className="space-y-3 text-xs">
						<div className="grid grid-cols-1 gap-3 md:grid-cols-4">
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<p className="text-[#9ca3af] text-lg">
									{t("reports.actionsToday")}
								</p>
								<p className="text-lg font-semibold text-[#f1f1f3]">
									{auditSummary?.totalActionsToday ?? 0}
								</p>
							</div>
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3 text-lg">
								<p className="text-[#9ca3af]">{t("reports.actionsThisWeek")}</p>
								<p className="text-lg font-semibold text-[#f1f1f3]">
									{auditSummary?.totalActionsWeek ?? 0}
								</p>
							</div>
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3 md:col-span-2">
								<p className="text-[#9ca3af] text-lg">
									{t("reports.mostActiveUserToday")}
								</p>
								<p className="text-md font-semibold text-[#f1f1f3]">
									{auditSummary?.mostActiveUserToday?.userName || "-"}
								</p>
								<p className="text-[#9ca3af] text-sm">
									{auditSummary?.mostActiveUserToday?.totalActions || 0}{" "}
									{t("reports.actions")}
								</p>
							</div>
						</div>
						<div className="grid grid-cols-1 gap-2 md:grid-cols-6">
							<label className="flex flex-col gap-1 text-[#9ca3af] text-lg">
								<span>{fromDateLabel}</span>
								<input
									aria-label={fromDateLabel}
									type="date"
									value={auditFilters.from}
									onChange={(event) =>
										setAuditFilters((prev) => ({
											...prev,
											from: event.target.value,
											page: 1,
										}))
									}
									className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								/>
							</label>
							<label className="flex flex-col gap-1 text-lg text-[#9ca3af]">
								<span>{toDateLabel}</span>
								<input
									aria-label={toDateLabel}
									type="date"
									value={auditFilters.to}
									onChange={(event) =>
										setAuditFilters((prev) => ({
											...prev,
											to: event.target.value,
											page: 1,
										}))
									}
									className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								/>
							</label>
							<label className="flex flex-col gap-1 text-lg text-[#9ca3af]">
								<span>{t("reports.allUsers")}</span>
								<select
									aria-label={t("reports.allUsers")}
									value={auditFilters.userId}
									onChange={(event) =>
										setAuditFilters((prev) => ({
											...prev,
											userId: event.target.value,
											page: 1,
										}))
									}
									className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								>
									<option value="">{t("reports.allUsers")}</option>
									{auditOptions.users.map((user) => (
										<option key={user.userId} value={user.userId}>
											{user.userName} (
											{translateReportValue(
												user.userRole,
												t,
												uiLanguage,
												"userRole",
											)}
											)
										</option>
									))}
								</select>
							</label>
							<label className="flex flex-col gap-1 text-lg text-[#9ca3af]">
								<span>{t("reports.allModules")}</span>
								<select
									aria-label={t("reports.allModules")}
									value={auditFilters.module}
									onChange={(event) =>
										setAuditFilters((prev) => ({
											...prev,
											module: event.target.value,
											page: 1,
										}))
									}
									className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								>
									<option value="">{t("reports.allModules")}</option>
									{auditOptions.modules.map((moduleName) => (
										<option key={moduleName} value={moduleName}>
											{translateReportValue(
												moduleName,
												t,
												uiLanguage,
												"module",
											)}
										</option>
									))}
								</select>
							</label>
							<label className="flex flex-col gap-1 text-lg text-[#9ca3af]">
								<span>{t("reports.allActions")}</span>
								<select
									aria-label={t("reports.allActions")}
									value={auditFilters.action}
									onChange={(event) =>
										setAuditFilters((prev) => ({
											...prev,
											action: event.target.value,
											page: 1,
										}))
									}
									className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								>
									<option value="">{t("reports.allActions")}</option>
									{auditOptions.actions.map((action) => (
										<option key={action} value={action}>
											{translateReportValue(action, t, uiLanguage, "action")}
										</option>
									))}
								</select>
							</label>
							<label className="flex flex-col gap-1 text-lg text-[#9ca3af]">
								<span>{t("reports.searchEntityOrDetails")}</span>
								<input
									aria-label={t("reports.searchEntityOrDetails")}
									type="text"
									value={auditFilters.search}
									onChange={(event) =>
										setAuditFilters((prev) => ({
											...prev,
											search: event.target.value,
											page: 1,
										}))
									}
									placeholder={t("reports.searchEntityOrDetails")}
									className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								/>
							</label>
						</div>
						<div className="overflow-auto rounded border border-[#2a2a35]">
							<table className="min-w-full text-left text-xs">
								<thead className="bg-[#0f0f10] text-[#9ca3af]">
									<tr>
										<th className="px-3 py-2">{t("reports.timestamp")}</th>
										<th className="px-3 py-2">{t("reports.user")}</th>
										<th className="px-3 py-2">{t("reports.role")}</th>
										<th className="px-3 py-2">{t("reports.module")}</th>
										<th className="px-3 py-2">{t("reports.action")}</th>
										<th className="px-3 py-2">{t("reports.description")}</th>
										<th className="px-3 py-2">{t("reports.entity")}</th>
									</tr>
								</thead>
								<tbody>
									{auditResult.rows.map((entry) => (
										<tr
											key={entry.id}
											onClick={() => setSelectedAuditLog(entry)}
											className="cursor-pointer border-t border-[#2a2a35] hover:bg-main hover:text-white"
										>
											<td className="px-3 py-2">
												{toDisplayDate(entry.timestamp, uiLanguage)}
											</td>
											<td className="px-3 py-2">{entry.userName}</td>
											<td className="px-3 py-2">
												{translateReportValue(
													entry.userRole,
													t,
													uiLanguage,
													"userRole",
												)}
											</td>
											<td className="px-3 py-2">
												{translateReportValue(
													entry.module,
													t,
													uiLanguage,
													"module",
												)}
											</td>
											<td className="px-3 py-2">
												<span
													className={cx(
														"rounded-md px-2 py-1 text-sm font-medium",
														getActionBadgeColor(
															entry.action,
															entry.isSuspicious,
														),
													)}
												>
													{translateReportValue(
														entry.action,
														t,
														uiLanguage,
														"action",
													)}
												</span>
											</td>
											<td className="px-3 py-2">
												{translateAuditDetailText(entry.details, t, uiLanguage)}
											</td>
											<td className="px-3 py-2">
												{entry.entityLabel ||
													`${translateReportValue(entry.entityType || "-", t, uiLanguage, "entityType")}${entry.entityId ? ` #${entry.entityId}` : ""}`}
											</td>
										</tr>
									))}
									{auditResult.rows.length < 1 ? (
										<tr>
											<td
												colSpan={7}
												className="px-3 py-6 text-center text-[#9ca3af]"
											>
												{t("reports.noActivityForFilters")}
											</td>
										</tr>
									) : null}
								</tbody>
							</table>
						</div>
						<Pager
							page={auditResult.page}
							totalPages={auditResult.totalPages}
							onPageChange={(nextPage) =>
								setAuditFilters((prev) => ({ ...prev, page: nextPage }))
							}
						/>
					</div>
				) : reportTab === "cashier-activity" ? (
					<div className="space-y-3 text-xs">
						{cashierLoading ? (
							<p className="text-[#9ca3af]">
								{t("reports.loadingActivityMetrics")}
							</p>
						) : null}
						<div className="space-y-2">
							{cashierRows.map((row) => (
								<div
									key={row.userId}
									className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3"
								>
									<div className="flex flex-wrap items-center gap-2">
										<p className="text-lg font-semibold text-main">
											{row.displayName || row.username}
										</p>
										<span className="rounded bg-main text-white px-2 py-0.5 text-md">
											{translateReportValue(
												row.role,
												t,
												uiLanguage,
												"userRole",
											)}
										</span>
									</div>
									<div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-4">
										<div className="rounded text-lg border border-[#2a2a35] bg-white dark:bg-[#11131b] p-2">
											{t("reports.sales")}: {row.salesToday}{" "}
											{t("reports.today")} • {row.salesWeek} {t("reports.week")}{" "}
											• {row.salesMonth} {t("reports.month")}
										</div>
										<div className="rounded text-lg border border-[#2a2a35] bg-white dark:bg-[#11131b] p-2">
											{t("reports.revenue")}:{" "}
											{money(toNumber(row.revenueHandled, 0))}
										</div>
										<div className="rounded text-lg border border-[#2a2a35] bg-white dark:bg-[#11131b] p-2">
											{t("reports.discounts")}: {row.discountCount} •{" "}
											{money(toNumber(row.discountAmount, 0))}
										</div>
										<div className="rounded text-lg border border-[#2a2a35] bg-white dark:bg-[#11131b] p-2">
											{t("reports.refunds")}: {row.refundCount}
										</div>
									</div>
									<div className="mt-2 text-[#9ca3af] text-lg">
										{t("reports.repairs")}: {row.repairJobsCreated}{" "}
										{t("reports.created")} • {row.repairJobsCompleted}{" "}
										{t("reports.completed")}
									</div>
									<div className="mt-2 text-[#9ca3af] text-sm">
										{t("reports.loginLogout")}:{" "}
										{row.loginLogoutTimes
											.slice(0, 4)
											.map(
												(entry) =>
													`${translateReportValue(entry.action, t, uiLanguage, "action")} ${toDisplayDate(entry.timestamp, uiLanguage)}`,
											)
											.join(" • ") || "-"}
									</div>
								</div>
							))}
							{!cashierLoading && cashierRows.length < 1 ? (
								<p className="text-[#9ca3af]">
									{t("reports.noCashierActivityRecords")}
								</p>
							) : null}
						</div>
					</div>
				) : isSimpleOverviewMode ? (
					<div className="space-y-4 text-xs">
						<div className="rounded border border-[#2a2a35] bg-white dark:bg-black p-3">
							<p className="text-lg font-semibold text-[#f1f1f3]">
								{uiText("Current Financial Snapshot", "ملخص مالي حالي")}
							</p>
							<p className="mt-1 text-lg text-[#9ca3af]">
								{uiText("Period", "الفترة")}: {activePeriodLabel}
							</p>
						</div>
						{reportTab === "inventory-valuation" ? (
							<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
								<div className="rounded border border-[#1e3a8a] bg-[#1e3a8a]/15 p-6 flex flex-col justify-center items-start">
									<p className="text-black dark:text-white text-lg">
										{uiText("Inventory Cash Value", "القيمة النقدية للمخزون")}
									</p>
									<p className="mt-1 text-3xl font-semibold text-blue-600 dark:text-[#93c5fd]">
										{money(overviewSnapshot.inventoryValueCost ?? 0)}
									</p>
								</div>
								<div className="rounded border border-[#14532d] bg-[#14532d]/15 p-6 flex flex-col justify-center items-start">
									<p className="text-black dark:text-white text-lg">
										{uiText("Potential Retail Value", "قيمة البيع المتوقعة")}
									</p>
									<p className="mt-1 text-3xl font-semibold text-green-800 dark:text-green-400">
										{money(overviewSnapshot.inventoryValueRetail ?? 0)}
									</p>
								</div>
							</div>
						) : (
							<div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
								<div className="rounded border border-[#14532d] bg-[#14532d]/15 p-6 flex flex-col justify-center items-start">
									<p className="text-black dark:text-white text-lg">
										{uiText("Profit", "الربح")}
									</p>
									<p className="mt-1 text-2xl font-semibold text-green-800 dark:text-green-400">
										{money(overviewSnapshot.profit)}
									</p>
								</div>
								<div className="rounded border border-[#7f1d1d] bg-[#7f1d1d]/15 p-6 flex flex-col justify-center items-start">
									<p className="text-black dark:text-white text-lg">
										{uiText("Loss", "الخسارة")}
									</p>
									<p className="mt-1 text-2xl font-semibold text-red-800 dark:text-red-400">
										{money(overviewSnapshot.loss)}
									</p>
								</div>
								<div className="rounded border border-[#78350f] bg-[#78350f]/15 p-6 flex flex-col justify-center items-start">
									<p className="text-black dark:text-white text-lg">
										{uiText("Expenses", "المصروفات")}
									</p>
									<p className="mt-1 text-2xl font-semibold text-yellow-700 dark:text-[#fde68a]">
										{money(overviewSnapshot.expenses)}
									</p>
								</div>
								<div className="rounded border border-[#1e3a8a] bg-[#1e3a8a]/15 p-6 flex flex-col justify-center items-start">
									<p className="text-black dark:text-white text-lg">
										{uiText("Revenue", "الإيراد")}
									</p>
									<p className="mt-1 text-2xl font-semibold text-blue-600 dark:text-[#93c5fd]">
										{money(overviewSnapshot.revenue)}
									</p>
								</div>
								<div className="rounded border border-[#4f46e5] bg-[#4f46e5]/15 p-6 flex flex-col justify-center items-start xl:col-span-4 mt-2">
									<p className="text-black dark:text-white text-lg">
										{uiText("Inventory Credit", "رصيد المخزون")}
									</p>
									<div className="flex flex-col gap-1 mt-2 w-full text-md text-[#f1f1f3]">
										<div className="flex justify-between">
											<span>
												{uiText("Items Cost", "قيمه البضاعه في المخزن")}:
											</span>
											<span className="font-semibold">
												{money(overviewSnapshot.inventoryValueCost ?? 0)}
											</span>
										</div>
										<div className="flex justify-between">
											<span>
												{uiText(
													"Items Sell Price",
													"متوقع قيمه البضاعه بعد البيع",
												)}
												:
											</span>
											<span
												className="font-semibold cursor-help"
												title={uiText(
													"Potential Retail Value",
													"قيمة البيع المتوقعة",
												)}
											>
												{money(overviewSnapshot.inventoryValueRetail ?? 0)}
											</span>
										</div>
										<div className="border-t border-[#4f46e5]/40 my-1"></div>
										<div className="flex justify-between text-lg text-indigo-400 dark:text-indigo-300">
											<span>
												{uiText(
													"Total Profit (Sell - Cost)",
													"الربح الاجمالي (التكلفة - سعر البيع)",
												)}
												:
											</span>
											<span className="font-bold">
												{money(
													(overviewSnapshot.inventoryValueRetail ?? 0) -
														(overviewSnapshot.inventoryValueCost ?? 0),
												)}
											</span>
										</div>
									</div>
								</div>
							</div>
						)}
						<div className="rounded border border-[#2a2a35] bg-white dark:bg-black p-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<p className="text-[#9ca3af] text-lg">
									{uiText(
										"Use the period tabs above for quick checks. Open advanced for full analysis.",
										"استخدم أزرار الفترة بالأعلى للمتابعة السريعة، وافتح الوضع المتقدم للتحليل الكامل.",
									)}
								</p>
								<button
									type="button"
									onClick={() => setIsAdvancedReportsOpen(true)}
									className="rounded-md border border-[#22c55e] bg-[#22c55e]/15 px-3 py-1 text-md! text-green-800 dark:text-[#86efac]"
								>
									{uiText("Open Advanced Reports", "فتح التقارير المتقدمة")}
								</button>
							</div>
							<p className="mt-2 text-md text-[#9ca3af]">
								{uiText("Transactions", "المعاملات")}:{" "}
								{overviewSnapshot.transactions.toLocaleString(metricLocale, {
									maximumFractionDigits: 0,
								})}
							</p>
						</div>
					</div>
				) : (
					<div className="space-y-4 text-xs">
						{summaryItems.length > 0 ? (
							<div className="space-y-2">
								<p className="text-md uppercase tracking-wide text-[#9ca3af]">
									{translateReportFieldLabel("kpis", t, uiLanguage)}
								</p>
								<div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-4">
									{(kpiItems.length > 0
										? kpiItems
										: summaryItems.slice(0, 6)
									).map((item) => {
										const numericValue = parseNumericValue(item.value);
										const formattedValue =
											numericValue === null
												? translateReportValue(
														item.value,
														t,
														uiLanguage,
														item.key,
													)
												: formatMetricValue(numericValue, item.key);
										const tone = getKpiTone(item.key, numericValue);
										return (
											<div
												key={item.key}
												className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3"
											>
												<div className="flex items-center justify-between gap-2">
													<p className="text-[#9ca3af] text-md">
														{translateReportFieldLabel(item.key, t, uiLanguage)}
													</p>
													<span
														className={cn(
															"rounded border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide",
															KPI_TONE_BADGE_CLASS[tone],
														)}
													>
														{getMetricUnitLabel(item.key)}
													</span>
												</div>
												<p
													className={cn(
														"mt-1 text-sm font-semibold",
														KPI_TONE_CLASS[tone],
													)}
												>
													{formattedValue || "-"}
												</p>
											</div>
										);
									})}
								</div>
							</div>
						) : (
							<p className="text-[#9ca3af]">{t("reports.noSummaryData")}</p>
						)}

						<div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3 xl:col-span-2">
								<p className="mb-2 text-[#f1f1f3]">{t("reports.trend")}</p>
								<p className="mb-2 text-md text-[#9ca3af]">
									{uiLanguage === "ar"
										? `التجميع: ${granularityLabel}`
										: `Granularity: ${granularityLabel}`}
								</p>
								{primaryChartSection ? (
									<div className="h-72">
										<ResponsiveContainer width="100%" height="100%">
											<LineChart data={primaryChartRows as any[]}>
												<CartesianGrid strokeDasharray="3 3" stroke="#2a2a35" />
												<XAxis
													dataKey={primaryChartSection.xKey}
													tick={{ fill: "#9ca3af", fontSize: 11 }}
													minTickGap={22}
													tickFormatter={(value) =>
														formatAxisLabel(
															value,
															primaryChartSection.isTimeSeries ? 14 : 12,
														)
													}
												/>
												<YAxis
													tick={{ fill: "#9ca3af", fontSize: 11 }}
													tickFormatter={formatAxisMetricTick}
												/>
												<Tooltip formatter={chartTooltipFormatter} />
												<Legend />
												{primaryChartSection.valueKeys
													.slice(0, 2)
													.map((key, index) => (
														<Line
															key={key}
															type="monotone"
															dataKey={key}
															name={translateReportFieldLabel(
																key,
																t,
																uiLanguage,
															)}
															stroke={CHART_COLORS[index % CHART_COLORS.length]}
															strokeWidth={2.5}
															dot={false}
															connectNulls
														/>
													))}
											</LineChart>
										</ResponsiveContainer>
									</div>
								) : (
									<p className="text-[#9ca3af]">{t("reports.noSummaryData")}</p>
								)}
							</div>

							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<p className="mb-2 text-[#f1f1f3]">
									{translateReportFieldLabel("breakdown", t, uiLanguage)}
								</p>
								{breakdownChartSection ? (
									<div className="h-72">
										<ResponsiveContainer width="100%" height="100%">
											<BarChart data={breakdownChartRows as any[]}>
												<CartesianGrid strokeDasharray="3 3" stroke="#2a2a35" />
												<XAxis
													dataKey={breakdownChartSection.xKey}
													tick={{ fill: "#9ca3af", fontSize: 11 }}
													minTickGap={18}
													tickFormatter={(value) => formatAxisLabel(value, 14)}
												/>
												<YAxis
													tick={{ fill: "#9ca3af", fontSize: 11 }}
													tickFormatter={formatAxisMetricTick}
												/>
												<Tooltip formatter={chartTooltipFormatter} />
												<Legend />
												<Bar
													dataKey={breakdownChartSection.valueKeys[0]}
													name={translateReportFieldLabel(
														breakdownChartSection.valueKeys[0],
														t,
														uiLanguage,
													)}
													fill={CHART_COLORS[0]}
													radius={[4, 4, 0, 0]}
												/>
											</BarChart>
										</ResponsiveContainer>
									</div>
								) : (
									<p className="text-[#9ca3af]">{t("reports.noSummaryData")}</p>
								)}
							</div>
						</div>

						<div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<div className="mb-2 flex items-center justify-between gap-2">
									<p className="text-[#f1f1f3]">
										{uiText("Alerts Center", "مركز التنبيهات")}
									</p>
									<span className="rounded border border-[#2a2a35] bg-main dark:bg-[#11131b] px-2 py-0.5 text-md text-[#d1d5db]">
										{businessAlerts.length}
									</span>
								</div>
								{businessAlerts.length > 0 ? (
									<div className="space-y-2">
										{businessAlerts.map((alert) => (
											<div
												key={alert.id}
												className={cn(
													"rounded border px-2 py-2 text-md",
													getAlertToneClass(alert.level),
												)}
											>
												<p className="font-semibold">{alert.title}</p>
												<p>{alert.description}</p>
											</div>
										))}
									</div>
								) : (
									<p className="text-[#9ca3af]">
										{uiText(
											"No active critical alerts for this report.",
											"لا توجد تنبيهات حرجة لهذا التقرير.",
										)}
									</p>
								)}
							</div>

							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<p className="mb-2 text-[#f1f1f3]">
									{uiText("Targets vs Actual", "الأهداف مقابل الفعلي")}
								</p>
								{targetItems.length > 0 ? (
									<div className="space-y-2">
										{targetItems.map((item) => {
											const { variance, good } = getTargetVariance(item);
											const achievement =
												Math.abs(item.target) > 0.000001
													? item.higherIsBetter
														? (item.actual / item.target) * 100
														: (item.target /
																Math.max(Math.abs(item.actual), 0.000001)) *
															100
													: null;
											return (
												<div
													key={item.id}
													className="rounded border border-[#2a2a35] bg-white dark:bg-[#11131b] p-2"
												>
													<p className="text-md text-[#9ca3af]">{item.label}</p>
													<p className="text-[#f1f1f3]">
														{formatValueByUnit(item.actual, item.unit)} /{" "}
														<span className="text-[#9ca3af]">
															{formatValueByUnit(item.target, item.unit)}
														</span>
													</p>
													<p
														className={cn(
															"text-md",
															good ? "text-[#86efac]" : "text-[#fca5a5]",
														)}
													>
														{uiText("Variance", "الفرق")}:{" "}
														{variance >= 0 ? "+" : ""}
														{formatValueByUnit(variance, item.unit)}
														{achievement !== null
															? ` • ${achievement.toFixed(1)}%`
															: ""}
													</p>
												</div>
											);
										})}
									</div>
								) : (
									<p className="text-[#9ca3af]">
										{uiText(
											"Set business targets in Settings to compare against actuals.",
											"قم بضبط أهداف العمل من الإعدادات للمقارنة مع الأداء الفعلي.",
										)}
									</p>
								)}
							</div>

							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<p className="mb-2 text-[#f1f1f3]">
									{uiText(
										"Repair Pipeline & SLA Aging",
										"مسار الإصلاحات وأعمار زمن الخدمة",
									)}
								</p>
								{repairInsights ? (
									<div className="space-y-3">
										<div className="h-36">
											<ResponsiveContainer width="100%" height="100%">
												<BarChart
													data={repairInsights.pipeline.map((item) => ({
														stage: localizePipelineLabel(item.label),
														count: item.count,
													}))}
												>
													<CartesianGrid
														strokeDasharray="3 3"
														stroke="#2a2a35"
													/>
													<XAxis
														dataKey="stage"
														tick={{ fill: "#9ca3af", fontSize: 10 }}
														minTickGap={12}
													/>
													<YAxis
														tick={{ fill: "#9ca3af", fontSize: 10 }}
														tickFormatter={formatAxisMetricTick}
													/>
													<Tooltip
														formatter={(value: unknown) => [
															formatValueByUnit(toNumberSafe(value), "count"),
															uiText("Count", "عدد"),
														]}
													/>
													<Bar
														dataKey="count"
														fill="#22c55e"
														radius={[4, 4, 0, 0]}
													/>
												</BarChart>
											</ResponsiveContainer>
										</div>

										<div className="h-36">
											<ResponsiveContainer width="100%" height="100%">
												<BarChart
													data={repairInsights.openAging.map(
														(bucket, index) => ({
															bucket: localizeAgingLabel(bucket.label),
															open: bucket.count,
															completed:
																repairInsights.completionAging[index]?.count ||
																0,
														}),
													)}
												>
													<CartesianGrid
														strokeDasharray="3 3"
														stroke="#2a2a35"
													/>
													<XAxis
														dataKey="bucket"
														tick={{ fill: "#9ca3af", fontSize: 10 }}
													/>
													<YAxis
														tick={{ fill: "#9ca3af", fontSize: 10 }}
														tickFormatter={formatAxisMetricTick}
													/>
													<Tooltip />
													<Legend />
													<Bar
														dataKey="open"
														name={uiText("Open", "مفتوح")}
														fill="#f59e0b"
														radius={[4, 4, 0, 0]}
													/>
													<Bar
														dataKey="completed"
														name={uiText("Completed", "مكتمل")}
														fill="#6366f1"
														radius={[4, 4, 0, 0]}
													/>
												</BarChart>
											</ResponsiveContainer>
										</div>

										{repairInsights.averageCompletionHours !== null ? (
											<p className="text-md text-[#9ca3af]">
												{uiText("Avg completion", "متوسط الإكمال")}:{" "}
												<span className="text-[#f1f1f3]">
													{repairInsights.averageCompletionHours.toFixed(1)}h
												</span>
											</p>
										) : null}
									</div>
								) : (
									<p className="text-[#9ca3af]">
										{uiText(
											"No repair pipeline data in this report.",
											"لا توجد بيانات مسار إصلاحات في هذا التقرير.",
										)}
									</p>
								)}
							</div>
						</div>

						<div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<div className="mb-2 flex items-center justify-between gap-2">
									<p className="text-[#f1f1f3]">
										{uiText("Cash Health", "صحة التدفق النقدي")}
									</p>
									{cashHealthInsight ? (
										<span
											className={cn(
												"rounded border px-2 py-0.5 text-[10px] uppercase tracking-wide",
												getHealthToneClass(cashHealthInsight.status),
											)}
										>
											{cashHealthInsight.status}
										</span>
									) : null}
								</div>
								{cashHealthInsight ? (
									<div className="space-y-1 text-md">
										<p className="text-[#9ca3af]">
											{uiText("Opening", "افتتاحي")}:{" "}
											<span className="text-[#f1f1f3]">
												{cashHealthInsight.openingBalance !== null
													? money(cashHealthInsight.openingBalance)
													: "-"}
											</span>
										</p>
										<p className="text-[#9ca3af]">
											{uiText("Closing", "ختامي")}:{" "}
											<span className="text-[#f1f1f3]">
												{cashHealthInsight.closingBalance !== null
													? money(cashHealthInsight.closingBalance)
													: "-"}
											</span>
										</p>
										<p
											className={cn(
												"text-md",
												(cashHealthInsight.netCashFlow || 0) >= 0
													? "text-[#86efac]"
													: "text-[#fca5a5]",
											)}
										>
											{uiText("Net cash flow", "صافي التدفق النقدي")}:{" "}
											{cashHealthInsight.netCashFlow !== null
												? money(cashHealthInsight.netCashFlow)
												: "-"}
										</p>
										<p className="text-[#9ca3af]">
											{uiText("Inflows / Outflows", "وارد / صادر")}:{" "}
											<span className="text-[#f1f1f3]">
												{cashHealthInsight.totalInflows !== null
													? money(cashHealthInsight.totalInflows)
													: "-"}{" "}
												/{" "}
												{cashHealthInsight.totalOutflows !== null
													? money(cashHealthInsight.totalOutflows)
													: "-"}
											</span>
										</p>
									</div>
								) : (
									<p className="text-[#9ca3af]">
										{uiText(
											"No cash health metrics in this report.",
											"لا توجد مقاييس نقدية في هذا التقرير.",
										)}
									</p>
								)}
							</div>

							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<p className="mb-2 text-[#f1f1f3]">
									{uiText("Profit Drivers", "محركات الربحية")}
								</p>
								{profitDrivers ? (
									<div className="space-y-2 text-md">
										<div>
											<p className="mb-1 text-[#86efac]">
												{uiText("Top positive", "أفضل مساهمات")}
											</p>
											<div className="space-y-1">
												{profitDrivers.topPositive.length > 0 ? (
													profitDrivers.topPositive.map((row, index) => (
														<p
															key={`${row.label}-${index}`}
															className="text-[#d1d5db]"
														>
															{row.label}:{" "}
															<span className="text-[#86efac]">
																{money(row.profit)}
															</span>
														</p>
													))
												) : (
													<p className="text-[#9ca3af]">
														{uiText("None", "لا يوجد")}
													</p>
												)}
											</div>
										</div>
										<div>
											<p className="mb-1 text-[#fca5a5]">
												{uiText("Profit leaks", "تسربات الربح")}
											</p>
											<div className="space-y-1">
												{profitDrivers.profitLeaks.length > 0 ? (
													profitDrivers.profitLeaks.map((row, index) => (
														<p
															key={`${row.label}-leak-${index}`}
															className="text-[#d1d5db]"
														>
															{row.label}:{" "}
															<span className="text-[#fca5a5]">
																{money(row.profit)}
															</span>
															{row.margin !== null
																? ` (${row.margin.toFixed(2)}%)`
																: ""}
														</p>
													))
												) : (
													<p className="text-[#9ca3af]">
														{uiText("None", "لا يوجد")}
													</p>
												)}
											</div>
										</div>
									</div>
								) : (
									<p className="text-[#9ca3af]">
										{uiText(
											"No profit-driver rows in this report.",
											"لا توجد بيانات محركات ربحية في هذا التقرير.",
										)}
									</p>
								)}
							</div>

							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<div className="mb-2 flex items-center justify-between gap-2">
									<p className="text-[#f1f1f3]">
										{uiText("Inventory Health", "صحة المخزون")}
									</p>
									{inventoryHealthInsight ? (
										<span
											className={cn(
												"rounded border px-2 py-0.5 text-[10px] uppercase tracking-wide",
												getHealthToneClass(inventoryHealthInsight.status),
											)}
										>
											{inventoryHealthInsight.status}
										</span>
									) : null}
								</div>
								{inventoryHealthInsight ? (
									<div className="space-y-1 text-md text-[#9ca3af]">
										<p>
											{uiText("Total SKUs", "إجمالي الأصناف")}:{" "}
											<span className="text-[#f1f1f3]">
												{inventoryHealthInsight.totalSkus !== null
													? inventoryHealthInsight.totalSkus.toLocaleString(
															metricLocale,
														)
													: "-"}
											</span>
										</p>
										<p>
											{uiText("Low stock", "مخزون منخفض")}:{" "}
											<span className="text-[#fcd34d]">
												{inventoryHealthInsight.lowStockCount.toLocaleString(
													metricLocale,
												)}
											</span>
										</p>
										<p>
											{uiText("Dead stock", "مخزون راكد")}:{" "}
											<span className="text-[#fca5a5]">
												{inventoryHealthInsight.deadStockCount.toLocaleString(
													metricLocale,
												)}
											</span>
										</p>
										<p>
											{uiText("Risk value", "قيمة المخاطر")}:{" "}
											<span className="text-[#f1f1f3]">
												{money(
													(inventoryHealthInsight.lowStockValue || 0) +
														(inventoryHealthInsight.deadStockValue || 0),
												)}
											</span>
										</p>
										<p>
											{uiText("Stock health", "مؤشر صحة المخزون")}:{" "}
											<span className="text-[#f1f1f3]">
												{inventoryHealthInsight.stockHealthPercent !== null
													? `${inventoryHealthInsight.stockHealthPercent.toFixed(1)}%`
													: "-"}
											</span>
										</p>
									</div>
								) : (
									<p className="text-[#9ca3af]">
										{uiText(
											"No inventory health metrics in this report.",
											"لا توجد مقاييس صحة مخزون في هذا التقرير.",
										)}
									</p>
								)}
							</div>
						</div>

						<div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<p className="mb-2 text-[#f1f1f3]">
									{uiText("Action Queue", "قائمة الإجراءات")}
								</p>
								{actionQueue.length > 0 ? (
									<div className="space-y-2 text-md">
										{actionQueue.map((item, index) => (
											<div
												key={item.id}
												className={cn(
													"rounded border px-2 py-1",
													getActionPriorityClass(item.priority),
												)}
											>
												<p className="font-semibold">
													{index + 1}. {item.text}
												</p>
											</div>
										))}
									</div>
								) : (
									<p className="text-[#9ca3af]">
										{uiText(
											"No immediate actions detected.",
											"لا توجد إجراءات عاجلة حالياً.",
										)}
									</p>
								)}
							</div>

							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<div className="mb-2 flex items-center justify-between gap-2">
									<p className="text-[#f1f1f3]">
										{uiText("Data Quality", "جودة البيانات")}
									</p>
									{dataQualityInsight ? (
										<span
											className={cn(
												"rounded border px-2 py-0.5 text-[10px] uppercase tracking-wide",
												getHealthToneClass(dataQualityInsight.status),
											)}
										>
											{dataQualityInsight.score.toFixed(1)}%
										</span>
									) : null}
								</div>
								{dataQualityInsight ? (
									<div className="space-y-1 text-md text-[#9ca3af]">
										<p>
											{uiText("Rows scanned", "عدد الصفوف المفحوصة")}:{" "}
											<span className="text-[#f1f1f3]">
												{dataQualityInsight.scannedRows.toLocaleString(
													metricLocale,
												)}
											</span>
										</p>
										<p>
											{uiText("Missing values", "قيم مفقودة")}:{" "}
											<span className="text-[#fca5a5]">
												{dataQualityInsight.missingValues.toLocaleString(
													metricLocale,
												)}
											</span>
										</p>
										<p>
											{uiText("Unknown labels", "قيم غير معروفة")}:{" "}
											<span className="text-[#fde68a]">
												{dataQualityInsight.unknownLabels.toLocaleString(
													metricLocale,
												)}
											</span>
										</p>
										<p>
											{uiText("Numeric anomalies", "قيم رقمية شاذة")}:{" "}
											<span className="text-[#fca5a5]">
												{dataQualityInsight.numericAnomalies.toLocaleString(
													metricLocale,
												)}
											</span>
										</p>
										<p>
											{uiText("Missing dates", "تواريخ مفقودة")}:{" "}
											<span className="text-[#fde68a]">
												{dataQualityInsight.missingDates.toLocaleString(
													metricLocale,
												)}
											</span>
										</p>
									</div>
								) : (
									<p className="text-[#9ca3af]">
										{uiText(
											"No enough data to score quality for this report.",
											"لا توجد بيانات كافية لتقييم الجودة في هذا التقرير.",
										)}
									</p>
								)}
							</div>
						</div>

						<div className="rounded border border-[#2a2a35] bg-white dark:bg-[#0f0f10] p-3">
							<div className="mb-2 flex items-center justify-between gap-2">
								<p className="text-[#f1f1f3] text-lg">{t("reports.details")}</p>
								<button
									type="button"
									aria-expanded={showDetailedTables}
									onClick={() => setShowDetailedTables((current) => !current)}
									className="rounded border border-[#2a2a35] bg-main dark:bg-[#11131b] px-2 py-1 text-md! text-white"
								>
									{t("reports.details")} {showDetailedTables ? "-" : "+"}
								</button>
							</div>

							{showDetailedTables ? (
								<div className="space-y-3">
									{tableSections.map((section) => {
										const rows = section.rows.slice(0, 60);
										const columns = Object.keys(rows[0] || {}).slice(0, 8);
										if (rows.length < 1 || columns.length < 1) {
											return null;
										}
										return (
											<div
												key={section.key}
												className="rounded border border-[#2a2a35] bg-gray-200 dark:bg-[#11131b] p-3"
											>
												<p className="mb-2 text-[#f1f1f3] text-lg">
													{translateReportFieldLabel(
														section.key,
														t,
														uiLanguage,
													)}
												</p>
												<div className="overflow-auto">
													<table className="min-w-full text-left text-xs">
														<thead className="text-black dark:text-white">
															<tr>
																{columns.map((column) => (
																	<th key={column} className="px-2 py-1">
																		{translateReportFieldLabel(
																			column,
																			t,
																			uiLanguage,
																		)}
																	</th>
																))}
															</tr>
														</thead>
														<tbody>
															{rows.map((row, rowIndex) => (
																<tr
																	key={`${section.key}-${rowIndex}`}
																	className="border-t border-[#2a2a35]"
																>
																	{columns.map((column) => (
																		<td
																			key={column}
																			className="px-2 py-1 text-black dark:text-white"
																		>
																			{translateReportValue(
																				(row as any)[column],
																				t,
																				uiLanguage,
																				column,
																			)}
																		</td>
																	))}
																</tr>
															))}
														</tbody>
													</table>
												</div>
											</div>
										);
									})}
								</div>
							) : (
								<p className="text-[#9ca3af]">
									{tableSections.length > 0
										? `${translateReportFieldLabel("tableRows", t, uiLanguage)}: ${tableSections.length}`
										: t("reports.noSummaryData")}
								</p>
							)}
						</div>
					</div>
				)}
			</div>

			<Modal
				open={Boolean(selectedAuditLog)}
				onClose={() => setSelectedAuditLog(null)}
				title={t("reports.auditLogDetails")}
				t={t}
			>
				{selectedAuditLog ? (
					<div className="space-y-3 text-xs">
						<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2">
								<p className="text-[#9ca3af]">{t("reports.timestamp")}</p>
								<p>{toDisplayDate(selectedAuditLog.timestamp, uiLanguage)}</p>
							</div>
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2">
								<p className="text-[#9ca3af]">{t("reports.user")}</p>
								<p>
									{selectedAuditLog.userName} (
									{translateReportValue(
										selectedAuditLog.userRole,
										t,
										uiLanguage,
										"userRole",
									)}
									)
								</p>
							</div>
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2">
								<p className="text-[#9ca3af]">{t("reports.moduleAction")}</p>
								<p>
									{translateReportValue(
										selectedAuditLog.module,
										t,
										uiLanguage,
										"module",
									)}{" "}
									/{" "}
									{translateReportValue(
										selectedAuditLog.action,
										t,
										uiLanguage,
										"action",
									)}
								</p>
							</div>
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2">
								<p className="text-[#9ca3af]">{t("reports.entity")}</p>
								<p>
									{selectedAuditLog.entityLabel ||
										translateReportValue(
											selectedAuditLog.entityType || "-",
											t,
											uiLanguage,
											"entityType",
										)}
									{selectedAuditLog.entityId
										? ` (#${selectedAuditLog.entityId})`
										: ""}
								</p>
							</div>
						</div>
						<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2">
							<p className="text-[#9ca3af]">{t("reports.details")}</p>
							<p>
								{translateAuditDetailText(
									selectedAuditLog.details,
									t,
									uiLanguage,
								)}
							</p>
						</div>
						<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2">
							<p className="mb-2 text-[#9ca3af]">{t("reports.diffOldVsNew")}</p>
							<div className="max-h-52 space-y-1 overflow-auto">
								{auditDiffRows.length < 1 ? (
									<p className="text-[#9ca3af]">
										{t("reports.noDiffAvailable")}
									</p>
								) : (
									auditDiffRows.map((row) => (
										<div
											key={row.key}
											className={cx(
												"rounded border px-2 py-1",
												row.changeType === "added"
													? "border-[#22c55e]/30 bg-[#22c55e]/10"
													: row.changeType === "removed"
														? "border-[#ef4444]/30 bg-[#ef4444]/10"
														: row.changeType === "changed"
															? "border-[#f59e0b]/30 bg-[#f59e0b]/10"
															: "border-[#2a2a35]",
											)}
										>
											<p className="font-medium text-[#f1f1f3]">
												{translateReportFieldLabel(row.key, t, uiLanguage)}
											</p>
											<p className="text-[#fca5a5]">
												{t("reports.old")}:{" "}
												{translateReportValue(
													row.oldText || "-",
													t,
													uiLanguage,
													row.key,
												)}
											</p>
											<p className="text-[#86efac]">
												{t("reports.new")}:{" "}
												{translateReportValue(
													row.newText || "-",
													t,
													uiLanguage,
													row.key,
												)}
											</p>
										</div>
									))
								)}
							</div>
						</div>
					</div>
				) : null}
			</Modal>
		</div>
	);
}

export default memo(ReportsPage);
