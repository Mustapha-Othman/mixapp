import crypto from "node:crypto";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@prisma/client";

const databaseUrl = process.env.DATABASE_URL?.startsWith("file:")
	? process.env.DATABASE_URL
	: "file:./prisma/bootstrap.db";
const adapter = new PrismaBetterSqlite3({ url: databaseUrl });
const prisma = new PrismaClient({ adapter });

const DEFAULT_COUNTS = {
	suppliers: 45,
	technicians: 35,
	customers: 900,
	inventoryItems: 1600,
	repairs: 800,
	sales: 1400,
	expenses: 280,
};

const toPositiveInt = (value, fallback) => {
	const numeric = Number.parseInt(`${value ?? ""}`, 10);
	if (Number.isInteger(numeric) && numeric > 0) {
		return numeric;
	}
	return fallback;
};

const scale = toPositiveInt(process.env.SEED_SCALE, 1);
const COUNTS = Object.fromEntries(
	Object.entries(DEFAULT_COUNTS).map(([key, base]) => [
		key,
		Math.max(1, base * scale),
	]),
);

const seedValue = Number.parseInt(process.env.SEED_RANDOM ?? "20260315", 10);
const USER_PASSWORD_HASH_ALGO = "pbkdf2_sha512";
const USER_PASSWORD_HASH_ITERATIONS = 120000;
const USER_PASSWORD_HASH_BYTES = 64;

const mulberry32 = (initialSeed) => {
	let state = initialSeed >>> 0;
	return () => {
		state += 0x6d2b79f5;
		let value = Math.imul(state ^ (state >>> 15), 1 | state);
		value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
		return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
	};
};

const randomSource = mulberry32(
	Number.isFinite(seedValue) ? seedValue : 20260315,
);
const random = () => randomSource();
const randomInt = (min, max) =>
	Math.floor(random() * (Math.floor(max) - Math.ceil(min) + 1)) +
	Math.ceil(min);
const randomFloat = (min, max) => random() * (max - min) + min;
const chance = (value) => random() < value;
const pick = (values) => values[randomInt(0, values.length - 1)];
const numberText = (value, width = 4) => `${value}`.padStart(width, "0");
const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const addDays = (date, days) => new Date(date.getTime() + days * 86400000);
const dateBetween = (start, end) => {
	const startTime = start.getTime();
	const endTime = end.getTime();
	return new Date(startTime + Math.floor(random() * (endTime - startTime)));
};

const sampleUnique = (values, count) => {
	if (count <= 0 || values.length < 1) {
		return [];
	}
	if (count >= values.length) {
		return [...values];
	}
	const used = new Set();
	const selected = [];
	while (selected.length < count) {
		const index = randomInt(0, values.length - 1);
		if (used.has(index)) {
			continue;
		}
		used.add(index);
		selected.push(values[index]);
	}
	return selected;
};

const pickWeighted = (items) => {
	const total = items.reduce((sum, item) => sum + item.weight, 0);
	let marker = random() * total;
	for (const item of items) {
		marker -= item.weight;
		if (marker <= 0) {
			return item.value;
		}
	}
	return items[items.length - 1]?.value;
};

const createManyChunked = async (delegate, rows, chunkSize = 40) => {
	for (let index = 0; index < rows.length; index += chunkSize) {
		const chunk = rows.slice(index, index + chunkSize);
		if (chunk.length > 0) {
			await delegate.createMany({ data: chunk });
		}
	}
};

const hashUserPassword = (password) => {
	const normalizedPassword = `${password ?? ""}`.trim();
	const salt = crypto.randomBytes(16);
	const derived = crypto.pbkdf2Sync(
		normalizedPassword,
		salt,
		USER_PASSWORD_HASH_ITERATIONS,
		USER_PASSWORD_HASH_BYTES,
		"sha512",
	);
	return `${USER_PASSWORD_HASH_ALGO}$${USER_PASSWORD_HASH_ITERATIONS}$${salt.toString(
		"hex",
	)}$${derived.toString("hex")}`;
};

const FIRST_NAMES = [
	"محمد",
	"أحمد",
	"محمود",
	"مصطفى",
	"خالد",
	"علي",
	"حسين",
	"يوسف",
	"رامي",
	"طارق",
	"سلمان",
	"عبدالله",
	"إبراهيم",
	"وليد",
	"ياسر",
	"عمر",
	"نادر",
	"فهد",
	"عبدالرحمن",
	"مروان",
	"سارة",
	"فاطمة",
	"ليلى",
	"هدى",
	"أمل",
	"ريم",
	"نور",
	"مها",
	"سلمى",
	"جنى",
	"رنا",
	"حنان",
	"نجلاء",
	"عبير",
	"شهد",
	"وفاء",
	"رغد",
	"يمنى",
	"سمية",
	"دينا",
];

const FAMILY_NAMES = [
	"الأنصاري",
	"العتيبي",
	"الزهراني",
	"الغامدي",
	"القحطاني",
	"الشمري",
	"العنزي",
	"الهاشمي",
	"المالكي",
	"الشريف",
	"حسن",
	"خليل",
	"سالم",
	"عبدالعزيز",
	"الرفاعي",
	"المصري",
	"النجار",
	"الحداد",
	"الراشد",
	"العمري",
	"الصالح",
	"التميمي",
	"المطيري",
	"الشيباني",
	"الحربي",
];

const CITIES = [
	"الرياض",
	"جدة",
	"الدمام",
	"مكة",
	"المدينة",
	"الطائف",
	"أبها",
	"الخبر",
	"القصيم",
	"الدوحة",
	"دبي",
	"عمان",
	"القاهرة",
];

const DISTRICTS = [
	"النخيل",
	"الياسمين",
	"الروضة",
	"السلام",
	"النهضة",
	"الصفا",
	"العليا",
	"الرحاب",
	"الفيحاء",
	"الأندلس",
	"اليرموك",
	"النسيم",
];

const STREETS = [
	"الملك فهد",
	"التحلية",
	"الجامعة",
	"القدس",
	"النجاح",
	"التعاون",
	"الواحة",
	"الأمير سلطان",
	"الأميرة نورة",
	"الريان",
	"الثقافة",
	"الحرمين",
];

const SUPPLIER_PREFIXES = ["شركة", "مؤسسة", "مجموعة", "مركز", "وكالة", "مخازن"];

const SUPPLIER_TERMS = [
	"الأفق",
	"النور",
	"التقنية",
	"النخبة",
	"الاتصال",
	"المحترف",
	"الهواتف",
	"الابتكار",
	"السرعة",
	"الدعم",
];

const SUPPLIER_SUFFIXES = ["للتجارة", "للإلكترونيات", "للصيانة", "للجملة"];

const TECH_SPECIALTIES = [
	"صيانة الشاشات",
	"صيانة البورد",
	"استبدال البطاريات",
	"صيانة دوائر الشحن",
	"برمجة السوفتوير",
	"فحص الأعطال المتقدمة",
	"صيانة الكاميرات",
];

const INVENTORY_CATEGORIES = [
	"قطع غيار",
	"شاشات",
	"بطاريات",
	"شواحن",
	"كابلات",
	"سماعات",
	"أغطية حماية",
	"أدوات صيانة",
	"إكسسوارات",
];

const CATEGORY_TYPE = {
	"قطع غيار": "BOTH",
	شاشات: "BOTH",
	بطاريات: "BOTH",
	شواحن: "FOR_SALE",
	كابلات: "FOR_SALE",
	سماعات: "FOR_SALE",
	"أغطية حماية": "FOR_SALE",
	"أدوات صيانة": "INTERNAL_USE",
	إكسسوارات: "FOR_SALE",
};

const INVENTORY_BASE_NAMES = [
	"شاشة OLED",
	"بطارية أصلية",
	"منفذ شحن",
	"فلكس باور",
	"عدسة كاميرا",
	"كاميرا خلفية",
	"شاحن سريع",
	"كابل Type-C",
	"سماعة بلوتوث",
	"غطاء سيليكون",
	"لاصق حماية",
	"سماعة داخلية",
	"مايكروفون",
	"زر طاقة",
	"مفك صيانة دقيق",
	"قاعدة لحام",
];

const INVENTORY_BRANDS = [
	"Apple",
	"Samsung",
	"Xiaomi",
	"Huawei",
	"Oppo",
	"Infinix",
	"Realme",
	"Nokia",
	"Honor",
	"Anker",
	"Baseus",
];

const DEVICE_CATALOG = [
	{
		brand: "Apple",
		models: ["iPhone 11", "iPhone 12", "iPhone 13", "iPhone 14", "iPhone 15"],
	},
	{ brand: "Samsung", models: ["S21", "S22", "S23", "A54", "A34"] },
	{
		brand: "Xiaomi",
		models: ["Redmi Note 12", "Redmi Note 13", "Mi 11", "Mi 12"],
	},
	{ brand: "Huawei", models: ["Nova 9", "Nova 11", "P40", "P50"] },
	{ brand: "Oppo", models: ["Reno 8", "Reno 10", "A78", "A58"] },
	{ brand: "Infinix", models: ["Note 30", "Zero 20", "Hot 40"] },
];

const DEVICE_COLORS = ["أسود", "أبيض", "أزرق", "أخضر", "ذهبي", "فضي", "بنفسجي"];

const REPAIR_ISSUES = [
	"الجهاز لا يشحن نهائياً.",
	"الشاشة مكسورة وتوجد نقاط سوداء.",
	"البطارية تنفد بسرعة عالية.",
	"الجهاز يفصل أثناء المكالمة.",
	"الكاميرا الخلفية لا تعمل.",
	"الجهاز يسخن بشكل غير طبيعي.",
	"لا يوجد صوت أثناء المكالمات.",
	"زر التشغيل لا يستجيب.",
	"مشكلة في شبكة الاتصال.",
	"الجهاز متوقف على الشعار.",
];

const REPAIR_DIAGNOSIS = [
	"تم اكتشاف خلل في دائرة الشحن.",
	"تلف في الشاشة الداخلية ويستلزم الاستبدال.",
	"البطارية متضخمة وتحتاج تغيير فوري.",
	"عطل في فلكس التشغيل.",
	"تلف في وحدة السماعة الداخلية.",
	"ضعف في استقبال الشبكة بسبب هوائي الجهاز.",
	"خلل برمجي يتطلب إعادة تهيئة النظام.",
];

const REPAIR_NOTES = [
	"تم التواصل مع العميل وإبلاغه بالتكلفة.",
	"بانتظار توفر القطعة من المورد.",
	"تم اختبار الجهاز بعد الصيانة بنجاح.",
	"تم تنظيف الجهاز داخلياً أثناء الصيانة.",
	"تمت المعاينة الأولية وسيتم التحديث لاحقاً.",
];

const MANUAL_PART_NAMES = [
	"مادة لحام",
	"لاصق شاشة",
	"فلكس بديل",
	"مادة تنظيف دوائر",
	"سلك توصيل دقيق",
];

const PAYMENT_METHODS = ["CASH", "CARD", "TRANSFER", "OTHER"];

const EXPENSE_TEMPLATES = {
	RENT: ["إيجار الفرع الرئيسي", "إيجار مخزن القطع", "إيجار مستودع جانبي"],
	UTILITIES: ["فاتورة كهرباء", "فاتورة ماء", "فاتورة إنترنت", "فاتورة هاتف"],
	SUPPLIES: ["مواد تغليف", "أكياس وفواتير", "قرطاسية", "مستلزمات تنظيف"],
	SALARY: ["رواتب فنيين", "رواتب كاشير", "حوافز فريق الصيانة"],
	EQUIPMENT: ["شراء أدوات صيانة", "صيانة أجهزة الفحص", "استبدال طابعة فواتير"],
	MARKETING: ["حملة إعلانية رقمية", "إعلانات محلية", "تصميم مطبوعات دعائية"],
	OTHER: ["مصاريف نقل", "رسوم خدمات", "مصروفات متنوعة"],
};

const EXPENSE_RANGE = {
	RENT: [3500, 12000],
	UTILITIES: [200, 1800],
	SUPPLIES: [80, 950],
	SALARY: [1200, 9000],
	EQUIPMENT: [300, 4500],
	MARKETING: [150, 3500],
	OTHER: [50, 2000],
};

const PHONE_PREFIXES = ["+9665", "+2010", "+9715", "+9627", "+2126"];

const buildArabicName = () =>
	`${pick(FIRST_NAMES)} ${pick(FIRST_NAMES)} ${pick(FAMILY_NAMES)}`;
const buildAddress = () =>
	`حي ${pick(DISTRICTS)}، شارع ${pick(STREETS)}، ${pick(CITIES)}`;
const buildPhone = (indexOffset = 0) => {
	const prefix = pick(PHONE_PREFIXES);
	const suffix = numberText((70000000 + indexOffset) % 100000000, 8);
	return `${prefix}${suffix}`;
};

const getCategoryCostRange = (category) => {
	switch (category) {
		case "شاشات":
			return [25, 180];
		case "بطاريات":
			return [10, 80];
		case "قطع غيار":
			return [8, 140];
		case "أدوات صيانة":
			return [15, 220];
		default:
			return [3, 60];
	}
};

const getRepairStatusPath = (status) => {
	switch (status) {
		case "RECEIVED":
			return ["RECEIVED"];
		case "DIAGNOSING":
			return ["RECEIVED", "DIAGNOSING"];
		case "WAITING_PARTS":
			return ["RECEIVED", "DIAGNOSING", "WAITING_PARTS"];
		case "IN_REPAIR":
			return ["RECEIVED", "DIAGNOSING", "IN_REPAIR"];
		case "READY":
			return ["RECEIVED", "DIAGNOSING", "IN_REPAIR", "READY"];
		case "DELIVERED":
			return ["RECEIVED", "DIAGNOSING", "IN_REPAIR", "READY", "DELIVERED"];
		case "CANCELLED":
			return ["RECEIVED", "DIAGNOSING", "CANCELLED"];
		default:
			return ["RECEIVED"];
	}
};

const clearDatabase = async () => {
	console.log("Clearing all database tables...");
	const tableRows = await prisma.$queryRawUnsafe(
		`SELECT name
		 FROM sqlite_master
		 WHERE type = 'table'
		   AND name NOT LIKE 'sqlite_%';`,
	);

	const tableNames = (tableRows || [])
		.map((row) => `${row?.name ?? ""}`.trim())
		.filter(Boolean)
		.filter((name) => name !== "_prisma_migrations");

	await prisma.$executeRawUnsafe("PRAGMA foreign_keys = OFF;");
	for (const tableName of tableNames) {
		const escaped = tableName.replaceAll('"', '""');
		await prisma.$executeRawUnsafe(`DELETE FROM "${escaped}";`);
	}
	try {
		await prisma.$executeRawUnsafe(`DELETE FROM "sqlite_sequence";`);
	} catch (_error) {
		// sqlite_sequence may not exist on some fresh databases.
	}
	await prisma.$executeRawUnsafe("PRAGMA foreign_keys = ON;");
};

const run = async () => {
	const now = new Date();
	const seedStart = addDays(now, -540);

	console.log(`Database URL: ${databaseUrl}`);
	console.log(`Seed random value: ${seedValue}`);
	console.log(`Seed scale: ${scale}`);
	console.log("Target counts:", COUNTS);

	await clearDatabase();

	await prisma.appSetting.create({
		data: {
			id: 1,
			shopName: "مركز ميكس آب للصيانة",
			address: "شارع الملك فهد، الرياض",
			phone: "+966512345678",
			email: "info@mixapp.local",
			defaultTaxRate: 15,
			invoicePrefix: "INV",
			invoiceNotesTemplate: "شكراً لثقتكم، نرحب بكم دائماً.",
			firstLaunchCompleted: true,
		},
	});

	await prisma.appUser.createMany({
		data: [
			{
				username: "admin",
				displayName: "System Admin",
				role: "ADMIN",
				isActive: true,
				passwordHash: hashUserPassword(
					process.env.UNOLITESYSTEM_DEFAULT_ADMIN_PIN || "1234",
				),
			},
			{
				username: "cashier",
				displayName: "Default Cashier",
				role: "CASHIER",
				isActive: true,
				passwordHash: hashUserPassword(
					process.env.UNOLITESYSTEM_DEFAULT_CASHIER_PIN || "1111",
				),
			},
		],
	});

	const supplierRows = Array.from({ length: COUNTS.suppliers }, (_, index) => ({
		name: `${pick(SUPPLIER_PREFIXES)} ${pick(SUPPLIER_TERMS)} ${pick(
			SUPPLIER_SUFFIXES,
		)} ${numberText(index + 1, 2)}`,
		contactPerson: buildArabicName(),
		phone: buildPhone(index + 11),
		email: chance(0.78) ? `supplier${index + 1}@example.com` : null,
		address: buildAddress(),
	}));
	await createManyChunked(prisma.supplier, supplierRows);
	const suppliers = await prisma.supplier.findMany({ select: { id: true } });

	const technicianRows = Array.from(
		{ length: COUNTS.technicians },
		(_, index) => ({
			name: buildArabicName(),
			phone: buildPhone(index + 1001),
			specialty: pick(TECH_SPECIALTIES),
		}),
	);
	await createManyChunked(prisma.technician, technicianRows);
	const technicians = await prisma.technician.findMany({
		select: { id: true },
	});

	const customerRows = Array.from({ length: COUNTS.customers }, (_, index) => ({
		name: buildArabicName(),
		phone: buildPhone(index + 7001),
		email: chance(0.48) ? `customer${index + 1}@example.com` : null,
		address: chance(0.85) ? buildAddress() : null,
	}));
	await createManyChunked(prisma.customer, customerRows);
	const customers = await prisma.customer.findMany({ select: { id: true } });
	const customerIds = customers.map((item) => item.id);

	const inventoryRows = Array.from(
		{ length: COUNTS.inventoryItems },
		(_, index) => {
			const category = pick(INVENTORY_CATEGORIES);
			const [minCost, maxCost] = getCategoryCostRange(category);
			const costPrice = roundMoney(randomFloat(minCost, maxCost));
			const sellPrice = roundMoney(costPrice * randomFloat(1.15, 2.25));
			const quantity = randomInt(0, 180);
			const supplierId = chance(0.9) ? pick(suppliers).id : null;
			const brand = pick(INVENTORY_BRANDS);
			return {
				name: `${pick(INVENTORY_BASE_NAMES)} ${brand}`,
				sku: `SKU-${numberText(index + 1, 6)}`,
				barcode: chance(0.72) ? `${800000000000 + index}` : null,
				category,
				type: CATEGORY_TYPE[category] ?? "FOR_SALE",
				brand,
				model: `M-${numberText(randomInt(1, 9999), 4)}`,
				costPrice,
				sellPrice,
				quantity,
				minQuantity: randomInt(2, 20),
				supplierId,
			};
		},
	);
	await createManyChunked(prisma.inventoryItem, inventoryRows);
	const inventoryItems = await prisma.inventoryItem.findMany({
		select: {
			id: true,
			type: true,
			costPrice: true,
			sellPrice: true,
			quantity: true,
		},
	});
	const saleableInventory = inventoryItems.filter(
		(item) => item.type !== "INTERNAL_USE",
	);

	const repairRows = [];
	for (let index = 0; index < COUNTS.repairs; index += 1) {
		const customerId = pick(customerIds);
		const status = pickWeighted([
			{ value: "RECEIVED", weight: 10 },
			{ value: "DIAGNOSING", weight: 14 },
			{ value: "WAITING_PARTS", weight: 16 },
			{ value: "IN_REPAIR", weight: 20 },
			{ value: "READY", weight: 16 },
			{ value: "DELIVERED", weight: 20 },
			{ value: "CANCELLED", weight: 4 },
		]);
		const priority = pickWeighted([
			{ value: "LOW", weight: 10 },
			{ value: "NORMAL", weight: 55 },
			{ value: "HIGH", weight: 25 },
			{ value: "URGENT", weight: 10 },
		]);
		const receivedAt = dateBetween(seedStart, now);
		const estimatedCompletionDate = addDays(receivedAt, randomInt(1, 12));
		const estimatedCost = roundMoney(randomFloat(80, 900));
		const laborCost = roundMoney(randomFloat(20, 260));
		const deposit = chance(0.7)
			? roundMoney(randomFloat(0, Math.max(estimatedCost * 0.35, 1)))
			: 0;

		let completedAt = null;
		let deliveredAt = null;
		if (["READY", "DELIVERED", "CANCELLED"].includes(status)) {
			completedAt = addDays(receivedAt, randomInt(1, 18));
		}
		if (status === "DELIVERED") {
			deliveredAt = addDays(completedAt ?? receivedAt, randomInt(0, 5));
		}

		const finalCost =
			["READY", "DELIVERED", "IN_REPAIR", "WAITING_PARTS"].includes(status) &&
			chance(0.8)
				? roundMoney(Math.max(estimatedCost + randomFloat(-40, 180), 30))
				: null;

		const device = pick(DEVICE_CATALOG);
		repairRows.push({
			ticketNumber: `RPR-${receivedAt.getFullYear()}-${numberText(
				index + 1,
				6,
			)}`,
			customerId,
			deviceBrand: device.brand,
			deviceModel: pick(device.models),
			deviceColor: pick(DEVICE_COLORS),
			serialNumber: chance(0.82)
				? `SN${numberText(index + randomInt(300000, 900000), 8)}`
				: null,
			passwordPin: chance(0.18) ? `${randomInt(1000, 9999)}` : null,
			issueDescription: pick(REPAIR_ISSUES),
			diagnosis: chance(0.74) ? pick(REPAIR_DIAGNOSIS) : null,
			status,
			priority,
			estimatedCost,
			finalCost,
			deposit,
			laborCost,
			assignedTechnicianId: chance(0.82) ? pick(technicians).id : null,
			receivedAt,
			estimatedCompletionDate,
			completedAt,
			deliveredAt,
			internalNotes: chance(0.6) ? pick(REPAIR_NOTES) : null,
		});
	}
	await createManyChunked(prisma.repairJob, repairRows);
	const repairs = await prisma.repairJob.findMany({
		select: {
			id: true,
			ticketNumber: true,
			customerId: true,
			status: true,
			receivedAt: true,
			estimatedCost: true,
			finalCost: true,
		},
	});

	const repairStatusRows = [];
	for (const repair of repairs) {
		const path = getRepairStatusPath(repair.status);
		for (let step = 0; step < path.length; step += 1) {
			const toStatus = path[step];
			const fromStatus = step > 0 ? path[step - 1] : null;
			repairStatusRows.push({
				repairJobId: repair.id,
				fromStatus,
				toStatus,
				note:
					step === path.length - 1
						? "تم تحديث حالة الطلب."
						: "تحديث مسار الصيانة.",
				changedAt: addDays(new Date(repair.receivedAt), step),
			});
		}
	}
	await createManyChunked(prisma.repairStatusHistory, repairStatusRows);

	const repairPartRows = [];
	const stockLogRows = [];
	for (const repair of repairs) {
		const partCount = ["IN_REPAIR", "READY", "DELIVERED"].includes(
			repair.status,
		)
			? randomInt(1, 3)
			: chance(0.35)
				? 1
				: 0;
		const selectedParts = sampleUnique(inventoryItems, partCount);
		for (const item of selectedParts) {
			const quantity = randomInt(1, 2);
			const manualPart = chance(0.18);
			repairPartRows.push({
				repairJobId: repair.id,
				inventoryItemId: manualPart ? null : item.id,
				partName: manualPart
					? `${pick(MANUAL_PART_NAMES)} (${pick(["أصلي", "بديل", "اقتصادي"])})`
					: null,
				quantity,
				unitCost: roundMoney(Number(item.costPrice) * randomFloat(0.9, 1.15)),
				createdAt: addDays(new Date(repair.receivedAt), randomInt(0, 8)),
			});

			if (!manualPart) {
				stockLogRows.push({
					inventoryItemId: item.id,
					delta: -quantity,
					reason: "USED_IN_REPAIR",
					note: `استخدام قطعة في الطلب ${repair.ticketNumber}`,
					relatedRepairJobId: repair.id,
					relatedSaleId: null,
					createdAt: addDays(new Date(repair.receivedAt), randomInt(0, 8)),
				});
			}
		}
	}
	await createManyChunked(prisma.repairJobPart, repairPartRows);

	const saleBlueprints = [];
	for (let index = 0; index < COUNTS.sales; index += 1) {
		const paidAt = dateBetween(seedStart, now);
		const lineCount = randomInt(1, 4);
		const pickedItems = sampleUnique(saleableInventory, lineCount);
		const lines = pickedItems.map((item) => {
			const quantity = randomInt(1, 3);
			const unitPrice = roundMoney(
				Number(item.sellPrice) * randomFloat(0.9, 1.1),
			);
			return {
				inventoryItemId: item.id,
				quantity,
				unitPrice,
				subtotal: roundMoney(unitPrice * quantity),
			};
		});
		const totalAmount = roundMoney(
			lines.reduce((sum, line) => sum + line.subtotal, 0),
		);
		const discountAmount = chance(0.36)
			? roundMoney(totalAmount * randomFloat(0.02, 0.18))
			: 0;
		const finalAmount = roundMoney(Math.max(totalAmount - discountAmount, 0));
		const status = chance(0.03) ? "VOIDED" : "COMPLETED";
		const saleNumber = `SAL-${paidAt.getFullYear()}-${numberText(index + 1, 6)}`;
		saleBlueprints.push({
			saleNumber,
			customerId: chance(0.86) ? pick(customerIds) : null,
			status,
			totalAmount,
			discountAmount,
			finalAmount,
			paymentMethod: pick(PAYMENT_METHODS),
			paidAt,
			notes: chance(0.5) ? "مبيعات يومية من نقطة البيع." : null,
			lines,
		});
	}
	await createManyChunked(
		prisma.sale,
		saleBlueprints.map(({ lines, ...row }) => row),
	);
	const sales = await prisma.sale.findMany({
		select: {
			id: true,
			saleNumber: true,
			customerId: true,
			status: true,
			totalAmount: true,
			discountAmount: true,
			paidAt: true,
		},
	});
	const saleByNumber = new Map(sales.map((row) => [row.saleNumber, row]));

	const saleItemRows = [];
	for (const saleBlueprint of saleBlueprints) {
		const sale = saleByNumber.get(saleBlueprint.saleNumber);
		if (!sale) {
			continue;
		}
		for (const line of saleBlueprint.lines) {
			saleItemRows.push({
				saleId: sale.id,
				inventoryItemId: line.inventoryItemId,
				quantity: line.quantity,
				unitPrice: line.unitPrice,
				subtotal: line.subtotal,
			});
			stockLogRows.push({
				inventoryItemId: line.inventoryItemId,
				delta: -line.quantity,
				reason: "SALE",
				note: `حركة بيع مرتبطة بالفاتورة ${sale.saleNumber}`,
				relatedRepairJobId: null,
				relatedSaleId: sale.id,
				createdAt: new Date(sale.paidAt),
			});
		}
	}
	await createManyChunked(prisma.saleItem, saleItemRows);

	let invoiceCounter = 1;
	const invoiceRows = [];

	for (const sale of sales) {
		if (sale.status === "VOIDED" || !chance(0.87)) {
			continue;
		}
		const taxRate = pickWeighted([
			{ value: 0, weight: 20 },
			{ value: 5, weight: 15 },
			{ value: 15, weight: 65 },
		]);
		const subtotal = roundMoney(Number(sale.totalAmount));
		const taxAmount = roundMoney((subtotal * taxRate) / 100);
		const discountAmount = roundMoney(Number(sale.discountAmount));
		const total = roundMoney(
			Math.max(subtotal + taxAmount - discountAmount, 0),
		);
		const status = pickWeighted([
			{ value: "PAID", weight: 70 },
			{ value: "PARTIAL", weight: 20 },
			{ value: "SENT", weight: 10 },
		]);
		const amountPaid =
			status === "PAID"
				? total
				: status === "PARTIAL"
					? roundMoney(total * randomFloat(0.2, 0.8))
					: 0;
		const amountDue = roundMoney(Math.max(total - amountPaid, 0));
		invoiceRows.push({
			invoiceNumber: `INV-${new Date(sale.paidAt).getFullYear()}-${numberText(
				invoiceCounter,
				6,
			)}`,
			customerId: sale.customerId ?? pick(customerIds),
			repairJobId: null,
			saleId: sale.id,
			subtotal,
			taxRate,
			taxAmount,
			discountAmount,
			total,
			amountPaid,
			amountDue,
			status,
			cashierName: pick(FIRST_NAMES),
			dueDate: addDays(new Date(sale.paidAt), randomInt(2, 20)),
			paidAt:
				amountPaid > 0 ? addDays(new Date(sale.paidAt), randomInt(0, 5)) : null,
			notes: "فاتورة مبيعات مجمعة.",
		});
		invoiceCounter += 1;
	}

	for (const repair of repairs) {
		if (
			!["WAITING_PARTS", "IN_REPAIR", "READY", "DELIVERED"].includes(
				repair.status,
			)
		) {
			continue;
		}
		if (!chance(0.58)) {
			continue;
		}
		const subtotal = roundMoney(
			Number(repair.finalCost ?? repair.estimatedCost ?? randomFloat(70, 500)),
		);
		const taxRate = pickWeighted([
			{ value: 0, weight: 55 },
			{ value: 5, weight: 25 },
			{ value: 15, weight: 20 },
		]);
		const taxAmount = roundMoney((subtotal * taxRate) / 100);
		const discountAmount = chance(0.3)
			? roundMoney(subtotal * randomFloat(0.02, 0.12))
			: 0;
		const total = roundMoney(
			Math.max(subtotal + taxAmount - discountAmount, 0),
		);
		const status =
			repair.status === "DELIVERED"
				? pickWeighted([
						{ value: "PAID", weight: 75 },
						{ value: "PARTIAL", weight: 20 },
						{ value: "SENT", weight: 5 },
					])
				: repair.status === "READY"
					? pickWeighted([
							{ value: "PARTIAL", weight: 30 },
							{ value: "SENT", weight: 60 },
							{ value: "PAID", weight: 10 },
						])
					: pickWeighted([
							{ value: "DRAFT", weight: 55 },
							{ value: "SENT", weight: 45 },
						]);
		const amountPaid =
			status === "PAID"
				? total
				: status === "PARTIAL"
					? roundMoney(total * randomFloat(0.15, 0.7))
					: 0;
		invoiceRows.push({
			invoiceNumber: `INV-${new Date(repair.receivedAt).getFullYear()}-${numberText(
				invoiceCounter,
				6,
			)}`,
			customerId: repair.customerId,
			repairJobId: repair.id,
			saleId: null,
			subtotal,
			taxRate,
			taxAmount,
			discountAmount,
			total,
			amountPaid,
			amountDue: roundMoney(Math.max(total - amountPaid, 0)),
			status,
			cashierName: pick(FIRST_NAMES),
			dueDate: addDays(new Date(repair.receivedAt), randomInt(5, 25)),
			paidAt:
				amountPaid > 0
					? addDays(new Date(repair.receivedAt), randomInt(1, 18))
					: null,
			notes: "فاتورة صيانة.",
		});
		invoiceCounter += 1;
	}
	await createManyChunked(prisma.invoice, invoiceRows);

	const expenseRows = [];
	const expenseCategories = Object.keys(EXPENSE_TEMPLATES);
	for (let index = 0; index < COUNTS.expenses; index += 1) {
		const category = pick(expenseCategories);
		const [minValue, maxValue] = EXPENSE_RANGE[category];
		expenseRows.push({
			description: pick(EXPENSE_TEMPLATES[category]),
			amount: roundMoney(randomFloat(minValue, maxValue)),
			category,
			paidAt: dateBetween(seedStart, now),
			notes: chance(0.42) ? "تم الدفع من صندوق الفرع." : null,
		});
	}
	await createManyChunked(prisma.expense, expenseRows);

	for (const item of inventoryItems) {
		if (Number(item.quantity) === 0) {
			continue;
		}
		stockLogRows.push({
			inventoryItemId: item.id,
			delta: Number(item.quantity),
			reason: "RECEIVED_SHIPMENT",
			note: "رصيد افتتاحي للمخزون.",
			relatedRepairJobId: null,
			relatedSaleId: null,
			createdAt: dateBetween(seedStart, addDays(now, -120)),
		});
	}

	const extraAdjustmentCount = Math.max(
		120,
		Math.floor(COUNTS.inventoryItems * 0.18),
	);
	for (let index = 0; index < extraAdjustmentCount; index += 1) {
		const item = pick(inventoryItems);
		const reason = pickWeighted([
			{ value: "DAMAGED", weight: 35 },
			{ value: "RETURN", weight: 30 },
			{ value: "MANUAL_CORRECTION", weight: 35 },
		]);
		const delta =
			reason === "DAMAGED"
				? -randomInt(1, 3)
				: reason === "RETURN"
					? randomInt(1, 3)
					: chance(0.5)
						? randomInt(1, 2)
						: -randomInt(1, 2);
		stockLogRows.push({
			inventoryItemId: item.id,
			delta,
			reason,
			note: "حركة تعديل مخزون دورية.",
			relatedRepairJobId: null,
			relatedSaleId: null,
			createdAt: dateBetween(addDays(now, -200), now),
		});
	}
	await createManyChunked(prisma.stockAdjustmentLog, stockLogRows);

	const summary = await Promise.all([
		prisma.customer.count(),
		prisma.supplier.count(),
		prisma.technician.count(),
		prisma.inventoryItem.count(),
		prisma.repairJob.count(),
		prisma.repairJobPart.count(),
		prisma.repairStatusHistory.count(),
		prisma.sale.count(),
		prisma.saleItem.count(),
		prisma.invoice.count(),
		prisma.expense.count(),
		prisma.stockAdjustmentLog.count(),
	]);

	console.log("Seed completed with Arabic fake data:");
	console.log(`- Customers: ${summary[0]}`);
	console.log(`- Suppliers: ${summary[1]}`);
	console.log(`- Technicians: ${summary[2]}`);
	console.log(`- Inventory items: ${summary[3]}`);
	console.log(`- Repair jobs: ${summary[4]}`);
	console.log(`- Repair parts: ${summary[5]}`);
	console.log(`- Repair status history: ${summary[6]}`);
	console.log(`- Sales: ${summary[7]}`);
	console.log(`- Sale items: ${summary[8]}`);
	console.log(`- Invoices: ${summary[9]}`);
	console.log(`- Expenses: ${summary[10]}`);
	console.log(`- Stock adjustment logs: ${summary[11]}`);
};

run()
	.catch((error) => {
		console.error("Seed failed:", error);
		process.exitCode = 1;
	})
	.finally(async () => {
		await prisma.$disconnect();
	});
