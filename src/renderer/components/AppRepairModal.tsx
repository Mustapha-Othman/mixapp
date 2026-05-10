import { Save, UserPlus, UserX } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { cn } from "../../lib/utils";
import type { RepairPriority } from "../../types/database";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useCustomerStore } from "../stores/customerStore";
import { useFormsStore } from "../stores/formsStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useRepairStore } from "../stores/repairStore";
import { useUiStore } from "../stores/uiStore";
import ComboBox from "./ComboBox";
import Modal from "./Modal";
import PatternLockInput from "./PatternLockInput";

const INITIAL_QUICK_CUSTOMER_FORM = {
	name: "",
	phone: "",
	whatsappOptIn: false,
	whatsappNumber: "",
	email: "",
	address: "",
};

const INITIAL_REPAIR_FORM = {
	customerId: "",
	deviceBrand: "",
	deviceModel: "",
	deviceColor: "",
	serialNumber: "",
	passwordPin: "",
	issueDescription: "",
	priority: "NORMAL" as RepairPriority,
	deposit: "",
	estimatedCost: "",
	estimatedCompletionDate: "",
	assignedTechnicianId: "",
	internalNotes: "",
};
const DEVICE_REGEX =
	/(iphone|ايفون|samsung|سامسونج|galaxy|شاومي|xiaomi|redmi|ريدمي|poco|بوكو|pixel)\s*(note|s|a|x)?\s*\d{1,3}\s*(pro|max|plus|ultra)?/i;
const XIAOMI_REGEX =
	/(xiaomi|شاومي|redmi|ريدمي|poco|بوكو)\s*(note|mix|c|f|x)?\s*\d{1,3}\s*(pro|plus|ultra|lite|max)?/i;

const SAMSUNG_REGEX =
	/(samsung|سامسونج)\s*(galaxy)?\s*[asmfz]?\s*\d{1,3}\s*(ultra|plus|fe)?/i;

const IPHONE_REGEX = /(iphone|ايفون)\s*(\d{1,2}|se)\s*(pro|max|plus)?/i;
export function detectDeviceName(input: string): string[] {
	if (!input) return KNOWN_DEVICE_NAMES;

	const normalized = input.toLowerCase().trim();

	const regexMatch = DEVICE_REGEX.test(normalized);

	const results = KNOWN_DEVICE_NAMES.filter((device) =>
		device.toLowerCase().includes(normalized),
	);

	// fallback regex suggestion
	if (results.length === 0 && regexMatch) {
		return KNOWN_DEVICE_NAMES.slice(0, 20);
	}

	return results.slice(0, 20);
}

const KNOWN_DEVICE_NAMES = [
	// Apple iPhone
	"iphone",
	"ايفون",
	"iphone 6",
	"ايفون 6",
	"iphone 6s",
	"ايفون 6 اس",
	"iphone 7",
	"ايفون 7",
	"iphone 8",
	"ايفون 8",
	"iphone x",
	"ايفون اكس",
	"iphone xr",
	"ايفون اكس ار",
	"iphone xs",
	"ايفون اكس اس",
	"iphone xs max",
	"ايفون اكس اس ماكس",
	"iphone 11",
	"ايفون 11",
	"iphone 11 pro",
	"ايفون 11 برو",
	"iphone 11 pro max",
	"ايفون 11 برو ماكس",
	"iphone 12",
	"ايفون 12",
	"iphone 12 mini",
	"ايفون 12 ميني",
	"iphone 12 pro",
	"ايفون 12 برو",
	"iphone 12 pro max",
	"ايفون 12 برو ماكس",
	"iphone 13",
	"ايفون 13",
	"iphone 13 mini",
	"ايفون 13 ميني",
	"iphone 13 pro",
	"ايفون 13 برو",
	"iphone 13 pro max",
	"ايفون 13 برو ماكس",
	"iphone 14",
	"ايفون 14",
	"iphone 14 plus",
	"ايفون 14 بلس",
	"iphone 14 pro",
	"ايفون 14 برو",
	"iphone 14 pro max",
	"ايفون 14 برو ماكس",
	"iphone 15",
	"ايفون 15",
	"iphone 15 plus",
	"ايفون 15 بلس",
	"iphone 15 pro",
	"ايفون 15 برو",
	"iphone 15 pro max",
	"ايفون 15 برو ماكس",
	"iphone 16",
	"ايفون 16",
	"iphone 16 plus",
	"ايفون 16 بلس",
	"iphone 16 pro",
	"ايفون 16 برو",
	"iphone 16 pro max",
	"ايفون 16 برو ماكس",
	"iphone se",
	"ايفون اس اي",

	// Samsung Galaxy S
	"samsung galaxy s10",
	"سامسونج جالاكسي اس 10",
	"samsung galaxy s10 plus",
	"سامسونج جالاكسي اس 10 بلس",
	"samsung galaxy s20",
	"سامسونج جالاكسي اس 20",
	"samsung galaxy s20 plus",
	"سامسونج جالاكسي اس 20 بلس",
	"samsung galaxy s20 ultra",
	"سامسونج جالاكسي اس 20 الترا",
	"samsung galaxy s21",
	"سامسونج جالاكسي اس 21",
	"samsung galaxy s21 plus",
	"سامسونج جالاكسي اس 21 بلس",
	"samsung galaxy s21 ultra",
	"سامسونج جالاكسي اس 21 الترا",
	"samsung galaxy s22",
	"سامسونج جالاكسي اس 22",
	"samsung galaxy s22 plus",
	"سامسونج جالاكسي اس 22 بلس",
	"samsung galaxy s22 ultra",
	"سامسونج جالاكسي اس 22 الترا",
	"samsung galaxy s23",
	"سامسونج جالاكسي اس 23",
	"samsung galaxy s23 plus",
	"سامسونج جالاكسي اس 23 بلس",
	"samsung galaxy s23 ultra",
	"سامسونج جالاكسي اس 23 الترا",
	"samsung galaxy s24",
	"سامسونج جالاكسي اس 24",
	"samsung galaxy s24 plus",
	"سامسونج جالاكسي اس 24 بلس",
	"samsung galaxy s24 ultra",
	"سامسونج جالاكسي اس 24 الترا",
	"samsung galaxy s25",
	"سامسونج جالاكسي اس 25",
	"samsung galaxy s25 plus",
	"سامسونج جالاكسي اس 25 بلس",
	"samsung galaxy s25 ultra",
	"سامسونج جالاكسي اس 25 الترا",

	// Samsung Galaxy A
	"samsung galaxy a05",
	"سامسونج جالاكسي اي 05",
	"samsung galaxy a15",
	"سامسونج جالاكسي اي 15",
	"samsung galaxy a25",
	"سامسونج جالاكسي اي 25",
	"samsung galaxy a35",
	"سامسونج جالاكسي اي 35",
	"samsung galaxy a51",
	"سامسونج جالاكسي اي 51",
	"samsung galaxy a52",
	"samsung galaxy a55",
	"سامسونج جالاكسي اي 52",
	"سامسونج جالاكسي اي 55",
	"samsung galaxy a14",
	"سامسونج جالاكسي اي 14",
	"samsung galaxy a34",
	"سامسونج جالاكسي اي 34",
	"samsung galaxy a54",
	"سامسونج جالاكسي اي 54",

	// Samsung Galaxy Z
	"samsung galaxy z fold 4",
	"سامسونج جالاكسي زد فولد 4",
	"samsung galaxy z fold 5",
	"سامسونج جالاكسي زد فولد 5",
	"samsung galaxy z fold 6",
	"سامسونج جالاكسي زد فولد 6",
	"samsung galaxy z flip 4",
	"سامسونج جالاكسي زد فليب 4",
	"samsung galaxy z flip 5",
	"سامسونج جالاكسي زد فليب 5",
	"samsung galaxy z flip 6",
	"سامسونج جالاكسي زد فليب 6",

	// Google Pixel
	"google pixel 6",
	"جوجل بيكسل 6",
	"google pixel 6 pro",
	"جوجل بيكسل 6 برو",
	"google pixel 7",
	"جوجل بيكسل 7",
	"google pixel 7 pro",
	"جوجل بيكسل 7 برو",
	"google pixel 8",
	"جوجل بيكسل 8",
	"google pixel 8 pro",
	"جوجل بيكسل 8 برو",
	"google pixel 9",
	"جوجل بيكسل 9",
	"google pixel 9 pro",
	"جوجل بيكسل 9 برو",
	"google pixel 9 pro xl",
	"جوجل بيكسل 9 برو اكس ال",
	"google pixel fold",
	"جوجل بيكسل فولد",

	// Xiaomi
	"xiaomi 13",
	"شاومي 13",
	"xiaomi 13 pro",
	"شاومي 13 برو",
	"xiaomi 14",
	"شاومي 14",
	"xiaomi 14 pro",
	"شاومي 14 برو",
	"xiaomi 14 ultra",
	"شاومي 14 الترا",
	"xiaomi 15",
	"شاومي 15",
	"xiaomi 15 pro",
	"شاومي 15 برو",
	"xiaomi mix fold 3",
	"شاومي ميكس فولد 3",
	"xiaomi mix fold 4",
	"شاومي ميكس فولد 4",

	// Redmi
	"redmi note 12",
	"ريدمي نوت 12",
	"redmi note 13",
	"ريدمي نوت 13",
	"redmi note 13 pro",
	"ريدمي نوت 13 برو",
	"redmi note 14",
	"ريدمي نوت 14",
	"redmi note 14 pro",
	"ريدمي نوت 14 برو",
	"redmi 13c",
	"ريدمي 13 سي",
	"redmi 14c",
	"ريدمي 14 سي",
	"redmi a3",
	"ريدمي اي 3",

	// Poco
	"poco x5",
	"بوكو اكس 5",
	"poco x5 pro",
	"بوكو اكس 5 برو",
	"poco x6",
	"بوكو اكس 6",
	"poco x6 pro",
	"بوكو اكس 6 برو",
	"poco f5",
	"بوكو اف 5",
	"poco f6",
	"بوكو اف 6",
	"poco f6 pro",
	"بوكو اف 6 برو",
	"poco m6 pro",
	"بوكو ام 6 برو",

	// Huawei
	"huawei p50",
	"هواوي بي 50",
	"huawei p50 pro",
	"هواوي بي 50 برو",
	"huawei p60",
	"هواوي بي 60",
	"huawei p60 pro",
	"هواوي بي 60 برو",
	"huawei mate 50",
	"هواوي ميت 50",
	"huawei mate 50 pro",
	"هواوي ميت 50 برو",
	"huawei mate 60",
	"هواوي ميت 60",
	"huawei mate 60 pro",
	"هواوي ميت 60 برو",
	"huawei nova 11",
	"هواوي نوفا 11",
	"huawei nova 12",
	"هواوي نوفا 12",

	// Honor
	"honor 90",
	"اونر 90",
	"honor 90 pro",
	"اونر 90 برو",
	"honor 200",
	"اونر 200",
	"honor 200 pro",
	"اونر 200 برو",
	"honor magic 6",
	"اونر ماجيك 6",
	"honor magic 6 pro",
	"اونر ماجيك 6 برو",
	"honor x8",
	"اونر اكس 8",
	"honor x9",
	"اونر اكس 9",

	// Oppo
	"oppo find x6",
	"اوبو فايند اكس 6",
	"oppo find x6 pro",
	"اوبو فايند اكس 6 برو",
	"oppo find x7",
	"اوبو فايند اكس 7",
	"oppo find x7 pro",
	"اوبو فايند اكس 7 برو",
	"oppo reno 10",
	"اوبو رينو 10",
	"oppo reno 10 pro",
	"اوبو رينو 10 برو",
	"oppo reno 11",
	"اوبو رينو 11",
	"oppo reno 12",
	"اوبو رينو 12",
	"oppo a78",
	"اوبو اي 78",
	"oppo a98",
	"اوبو اي 98",

	// Realme
	"realme 12",
	"ريلمي 12",
	"realme 12 pro",
	"ريلمي 12 برو",
	"realme 12 pro plus",
	"ريلمي 12 برو بلس",
	"realme gt 5",
	"ريلمي جي تي 5",
	"realme gt 6",
	"ريلمي جي تي 6",
	"realme narzo 60",
	"ريلمي نارزو 60",
	"realme c55",
	"ريلمي سي 55",
	"realme c65",
	"ريلمي سي 65",

	// Vivo
	"vivo x100",
	"فيفو اكس 100",
	"vivo x100 pro",
	"فيفو اكس 100 برو",
	"vivo v29",
	"فيفو في 29",
	"vivo v30",
	"فيفو في 30",
	"vivo v30 pro",
	"فيفو في 30 برو",
	"vivo y100",
	"فيفو واي 100",
	"vivo y200",
	"فيفو واي 200",

	// OnePlus
	"oneplus 11",
	"ون بلس 11",
	"oneplus 12",
	"ون بلس 12",
	"oneplus 12r",
	"ون بلس 12 ار",
	"oneplus 13",
	"ون بلس 13",
	"oneplus nord 3",
	"ون بلس نورد 3",
	"oneplus nord 4",
	"ون بلس نورد 4",
	"oneplus nord ce 3",
	"ون بلس نورد سي اي 3",
	"oneplus open",
	"ون بلس اوبن",

	// Nothing
	"nothing phone 1",
	"ناثينج فون 1",
	"nothing phone 2",
	"ناثينج فون 2",
	"nothing phone 2a",
	"ناثينج فون 2 اي",
	"nothing phone 3a",
	"ناثينج فون 3 اي",

	// Motorola
	"motorola edge 40",
	"موتورولا ايدج 40",
	"motorola edge 40 pro",
	"موتورولا ايدج 40 برو",
	"motorola edge 50",
	"موتورولا ايدج 50",
	"motorola edge 50 pro",
	"موتورولا ايدج 50 برو",
	"motorola razr 40",
	"موتورولا رازر 40",
	"motorola razr 40 ultra",
	"موتورولا رازر 40 الترا",
	"motorola moto g84",
	"موتورولا موتو جي 84",
	"motorola moto g85",
	"موتورولا موتو جي 85",

	// Nokia
	"nokia g42",
	"نوكيا جي 42",
	"nokia g60",
	"نوكيا جي 60",
	"nokia x30",
	"نوكيا اكس 30",
	"nokia c32",
	"نوكيا سي 32",

	// Sony
	"sony xperia 1 v",
	"سوني اكسبيريا 1 في",
	"sony xperia 5 v",
	"سوني اكسبيريا 5 في",
	"sony xperia 10 v",
	"سوني اكسبيريا 10 في",
	"sony xperia 1 vi",
	"سوني اكسبيريا 1 في اي",

	// ASUS
	"asus rog phone 7",
	"اسوس روج فون 7",
	"asus rog phone 8",
	"اسوس روج فون 8",
	"asus rog phone 8 pro",
	"اسوس روج فون 8 برو",
	"asus zenfone 10",
	"اسوس زينفون 10",
	"asus zenfone 11 ultra",
	"اسوس زينفون 11 الترا",

	// Lenovo
	"lenovo legion phone duel 2",
	"لينوفو ليجن فون ديول 2",
	"lenovo legion phone 3",
	"لينوفو ليجن فون 3",

	// Infinix
	"infinix note 30",
	"انفينيكس نوت 30",
	"infinix note 40",
	"انفينيكس نوت 40",
	"infinix hot 30",
	"انفينيكس هوت 30",
	"infinix hot 40",
	"انفينيكس هوت 40",
	"infinix zero 30",
	"انفينيكس زيرو 30",

	// TECNO
	"tecno camon 20",
	"تكنو كامون 20",
	"tecno camon 30",
	"تكنو كامون 30",
	"tecno spark 10",
	"تكنو سبارك 10",
	"tecno spark 20",
	"تكنو سبارك 20",
	"tecno phantom x2",
	"تكنو فانتوم اكس 2",

	// Razer
	"razer phone 2",
	"رازر فون 2",

	// ZTE
	"zte nubia z50",
	"زد تي اي نوبيا زد 50",
	"zte nubia z60 ultra",
	"زد تي اي نوبيا زد 60 الترا",
	"zte blade a73",
	"زد تي اي بليد اي 73",
];

const KNOWN_DEVICE_COLORS = [
	"black",
	"اسود",
	"white",
	"ابيض",
	"silver",
	"فضي",
	"gray",
	"رمادي",
	"space gray",
	"رمادي فضائي",
	"graphite",
	"جرافيت",
	"titanium",
	"تيتانيوم",
	"gold",
	"جولد",
	"ذهبي",
	"rose gold",
	"ذهبي وردي",
	"جولد وردي",
	"tarlight",
	"ضوء النجوم",
	"midnight",
	"منتصف الليل",
	"blue",
	"ازرق",
	"deep blue",
	"ازرق غامق",
	"navy blue",
	"ازرق كحلي",
	"sky blue",
	"ازرق سماوي",
	"ocean blue",
	"ازرق محيطي",
	"sierra blue",
	"ازرق سييرا",
	"alpine blue",
	"ازرق جبلي",
	"green",
	"اخضر",
	"midnight green",
	"اخضر داكن",
	"sage green",
	"اخضر مريمي",
	"olive green",
	"اخضر زيتوني",
	"forest green",
	"اخضر غابي",
	"mint",
	"نعناعي",
	"teal",
	"اخضر مزرق",
	"red",
	"احمر",
	"product red",
	"احمر برودكت",
	"crimson",
	"قرمزي",
	"burgundy",
	"عنابي",
	"pink",
	"وردي",
	"light pink",
	"وردي فاتح",
	"hot pink",
	"وردي فوشيا",
	"purple",
	"بنفسجي",
	"deep purple",
	"بنفسجي غامق",
	"lavender",
	"لافندر",
	"lilac",
	"ليلكي",
	"violet",
	"بنفسجي فاتح",
	"yellow",
	"اصفر",
	"canary yellow",
	"اصفر كناري",
	"orange",
	"برتقالي",
	"coral",
	"مرجاني",
	"peach",
	"خوخي",
	"cream",
	"كريمي",
	"ivory",
	"عاجي",
	"sand",
	"رملي",
	"desert",
	"صحراوي",
	"brown",
	"بني",
	"bronze",
	"برونزي",
	"copper",
	"نحاسي",
	"gradient",
	"تدرجي",
	"rainbow",
	"قوس قزح",
	"phantom black",
	"اسود فانتوم",
	"phantom white",
	"ابيض فانتوم",
	"mystic bronze",
	"برونزي غامض",
	"prism blue",
	"ازرق منشوري",
	"aurora",
	"اورورا",
	"nebula",
	"سديمي",
	"glacier",
	"جليدي",
	"pearl",
	"لؤلؤي",
	"ceramic white",
	"ابيض سيراميك",
	"matte black",
	"اسود مطفي",
];
const KNOWN_DEVICE_BRANDS = [
	"Apple",
	"ابل",
	"Samsung",
	"سامسونج",
	"Google Pixel",
	"جوجل بيكسل",
	"Xiaomi",
	"شاومي",
	"Redmi",
	"ريدمي",
	"Poco",
	"بوكو",
	"Huawei",
	"هواوي",
	"Honor",
	"اونر",
	"Oppo",
	"اوبو",
	"Realme",
	"ريلمي",
	"Vivo",
	"فيفو",
	"OnePlus",
	"ون بلس",
	"Nothing",
	"ناثينج",
	"Motorola",
	"موتورولا",
	"Nokia",
	"نوكيا",
	"Sony",
	"سوني",
	"ASUS",
	"اسوس",
	"Lenovo",
	"لينوفو",
	"BlackBerry",
	"بلاك بيري",
	"HTC",
	"اتش تي سي",
	"LG",
	"ال جي",
	"ZTE",
	"زد تي اي",
	"TCL",
	"تي سي اي",
	"Alcatel",
	"الكاتيل",
	"Infinix",
	"انفينيكس",
	"TECNO",
	"تكنو",
	"itel",
	"ايتيل",
	"Meizu",
	"ميزو",
	"Microsoft Surface",
	"مايكروسوفت سيرفيس",
	"Amazon Fire",
	"امازون فاير",
	"HMD",
	"اتش إم دي",
	"Fairphone",
	"فيرفون",
	"Cat",
	"كات",
	"Razer",
	"رازر",
	"Sharp",
	"شارب",
	"Panasonic",
	"باناسونيك",
	"Philips",
	"فيليبس",
	"Micromax",
	"مايكروماكس",
	"Lava",
	"لافا",
	"Karbonn",
	"كاربون",
	"Coolpad",
	"كولباد",
	"Doogee",
	"دوجي",
	"Ulefone",
	"يوليفون",
	"Oukitel",
	"اوكيتيل",
	"Blackview",
	"بلاك فيو",
	"Wiko",
	"ويكو",
	"Cubot",
	"كيوبوت",
	"Gionee",
	"جيوني",
	"LeEco",
	"لي إيكو",
	"Essential",
	"ايسنشيال",
];

function AppRepairModal() {
	const isRepairModalOpen = useUiStore((state) => state.isRepairModalOpen);

	if (!isRepairModalOpen) {
		return null;
	}

	return <AppRepairModalContent />;
}

function AppRepairModalContent() {
	const { t, uiLanguage } = useLang();
	const setIsRepairModalOpen = useUiStore((state) => state.setIsRepairModalOpen);

	const {
		repairForm,
		setRepairForm,
		repairErrors,
		setRepairErrors,
		repairCredentialMode,
		setRepairCredentialMode,
		isRepairCustomerMenuOpen,
		setIsRepairCustomerMenuOpen,
		repairCustomerSearch,
		setRepairCustomerSearch,
		isQuickCustomerOpen,
		setIsQuickCustomerOpen,
		quickCustomerForm,
		setQuickCustomerForm,
		quickCustomerErrors,
		setQuickCustomerErrors,
		editingRepairId,
		setEditingRepairId,
	} = useFormsStore(
		useShallow((state) => ({
			repairForm: state.repairForm,
			setRepairForm: state.setRepairForm,
			repairErrors: state.repairErrors,
			setRepairErrors: state.setRepairErrors,
			repairCredentialMode: state.repairCredentialMode,
			setRepairCredentialMode: state.setRepairCredentialMode,
			isRepairCustomerMenuOpen: state.isRepairCustomerMenuOpen,
			setIsRepairCustomerMenuOpen: state.setIsRepairCustomerMenuOpen,
			repairCustomerSearch: state.repairCustomerSearch,
			setRepairCustomerSearch: state.setRepairCustomerSearch,
			isQuickCustomerOpen: state.isQuickCustomerOpen,
			setIsQuickCustomerOpen: state.setIsQuickCustomerOpen,
			quickCustomerForm: state.quickCustomerForm,
			setQuickCustomerForm: state.setQuickCustomerForm,
			quickCustomerErrors: state.quickCustomerErrors,
			setQuickCustomerErrors: state.setQuickCustomerErrors,
			editingRepairId: state.editingRepairId,
			setEditingRepairId: state.setEditingRepairId,
		})),
	);

	const { customers, setSelectedCustomerId, setSelectedCustomer } =
		useCustomerStore(
			useShallow((state) => ({
				customers: state.customers,
				setSelectedCustomerId: state.setSelectedCustomerId,
				setSelectedCustomer: state.setSelectedCustomer,
			})),
		);

	const { technicians, bootstrap } = useOperationsStore(
		useShallow((state) => ({
			technicians: state.technicians,
			bootstrap: state.bootstrap,
		})),
	);

	const { selectedRepairId, setSelectedRepairId } = useRepairStore(
		useShallow((state) => ({
			selectedRepairId: state.selectedRepairId,
			setSelectedRepairId: state.setSelectedRepairId,
		})),
	);

	const {
		runTask,
		api,
		loadCustomers,
		loadRepairs,
		loadRepairDetail,
		loadInvoices,
		refreshBootstrap,
	} = useAppActionsStore(
		useShallow((state) => ({
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadCustomers: state.actions.loadCustomers,
			loadRepairs: state.actions.loadRepairs,
			loadRepairDetail: state.actions.loadRepairDetail,
			loadInvoices: state.actions.loadInvoices,
			refreshBootstrap: state.actions.refreshBootstrap,
		})),
	);

	const closeRepairModal = useCallback(() => {
		setIsRepairModalOpen(false);
		setEditingRepairId(null);
		setRepairErrors({});
		setRepairForm({ ...INITIAL_REPAIR_FORM });
		setRepairCredentialMode("text");
		setIsRepairCustomerMenuOpen(false);
		setRepairCustomerSearch("");
		setIsQuickCustomerOpen(false);
		setQuickCustomerForm({ ...INITIAL_QUICK_CUSTOMER_FORM });
		setQuickCustomerErrors({});
	}, [
		setIsRepairModalOpen,
		setEditingRepairId,
		setRepairErrors,
		setRepairForm,
		setRepairCredentialMode,
		setIsRepairCustomerMenuOpen,
		setRepairCustomerSearch,
		setIsQuickCustomerOpen,
		setQuickCustomerForm,
		setQuickCustomerErrors,
	]);

	const selectedRepairCustomer = useMemo(
		() =>
			customers.rows.find(
				(customer) => `${customer.id}` === repairForm.customerId,
			) || null,
		[customers.rows, repairForm.customerId],
	);

	const filteredRepairCustomers = useMemo(() => {
		const searchTerm = repairCustomerSearch.trim().toLowerCase();
		return customers.rows
			.filter((customer) => {
				if (!searchTerm) {
					return true;
				}
				const haystack = `${customer.name} ${customer.phone}`.toLowerCase();
				return haystack.includes(searchTerm);
			})
			.slice(0, 8);
	}, [customers.rows, repairCustomerSearch]);

	const submitQuickCustomerFromRepair = useCallback(() => {
		const errors: Record<string, string> = {};
		if (!quickCustomerForm.name.trim()) {
			errors.name = t("validation.nameRequired");
		}
		if (!quickCustomerForm.phone.trim()) {
			errors.phone = t("validation.phoneRequired");
		}
		setQuickCustomerErrors(errors);
		if (Object.keys(errors).length > 0) {
			return;
		}

		void runTask(async () => {
			const payload = {
				name: quickCustomerForm.name.trim(),
				phone: quickCustomerForm.phone.trim(),
				email: quickCustomerForm.email.trim(),
				address: quickCustomerForm.address.trim(),
			};
			const created = await api.customers.create(payload);
			setSelectedCustomerId(created.id);
			const detail = await api.customers.getById(created.id);
			setSelectedCustomer(detail);
			setRepairForm((prev) => ({ ...prev, customerId: `${created.id}` }));
			setRepairCustomerSearch("");
			setIsRepairCustomerMenuOpen(false);
			setRepairErrors((prev) => ({ ...prev, customerId: "" }));
			setIsQuickCustomerOpen(false);
			setQuickCustomerForm({ ...INITIAL_QUICK_CUSTOMER_FORM });
			setQuickCustomerErrors({});
			await loadCustomers();
		}, t("repairModal.customerCreatedAndSelected"));
	}, [
		quickCustomerForm,
		t,
		setQuickCustomerErrors,
		runTask,
		api,
		setSelectedCustomerId,
		setSelectedCustomer,
		setRepairForm,
		setRepairCustomerSearch,
		setIsRepairCustomerMenuOpen,
		setRepairErrors,
		setIsQuickCustomerOpen,
		setQuickCustomerForm,
		loadCustomers,
	]);

	const submitRepairForm = useCallback(() => {
		const errors: Record<string, string> = {};
		if (!repairForm.customerId) {
			errors.customerId = t("repairModal.selectCustomer");
		}
		if (!repairForm.deviceBrand.trim()) {
			errors.deviceBrand = t("repairModal.deviceBrandRequired");
		}
		if (!repairForm.deviceModel.trim()) {
			errors.deviceModel = t("repairModal.deviceModelRequired");
		}
		if (!repairForm.deviceColor.trim()) {
			errors.deviceColor = t("repairModal.deviceColorRequired");
		}
		if (!repairForm.issueDescription.trim()) {
			errors.issueDescription = t("repairModal.issueDescriptionRequired");
		}
		setRepairErrors(errors);
		if (Object.keys(errors).length > 0) {
			return;
		}

		void runTask(
			async () => {
				const payload: Record<string, unknown> = {
					...repairForm,
					customerId: Number(repairForm.customerId),
					deposit: Number(repairForm.deposit),
					estimatedCost: Number(repairForm.estimatedCost),
					assignedTechnicianId: repairForm.assignedTechnicianId
						? Number(repairForm.assignedTechnicianId)
						: null,
					estimatedCompletionDate: repairForm.estimatedCompletionDate || null,
				};

				if (!repairForm.passwordPin.trim()) {
					delete payload.passwordPin;
				}

				if (editingRepairId) {
					await api.repairs.update(editingRepairId, payload);
					await Promise.all([
						loadRepairs(),
						selectedRepairId === editingRepairId
							? loadRepairDetail(editingRepairId)
							: Promise.resolve(),
						loadInvoices(),
						refreshBootstrap(),
					]);
				} else {
					const created = await api.repairs.create(payload);
					setSelectedRepairId(created.id);
					await Promise.all([
						loadRepairs(),
						loadRepairDetail(created.id),
						loadInvoices(),
						refreshBootstrap(),
					]);
				}

				closeRepairModal();
			},
			editingRepairId
				? t("repairModal.repairUpdated")
				: t("repairModal.repairTicketCreated"),
		);
	}, [
		repairForm,
		t,
		setRepairErrors,
		runTask,
		editingRepairId,
		api,
		loadRepairs,
		selectedRepairId,
		loadRepairDetail,
		loadInvoices,
		refreshBootstrap,
		setSelectedRepairId,
		closeRepairModal,
	]);

	const repairPriorityOptions = (bootstrap?.enums.repairPriority || []).filter(
		(p: string) => p === "NORMAL" || p === "URGENT",
	);
	const repairPriorityLabel = useCallback(
		(priority: RepairPriority) => {
			switch (priority) {
				case "NORMAL":
					return t("repairPriority.normal");
				case "URGENT":
					return t("repairPriority.urgent");
				default:
					return t("repairPriority.normal");
			}
		},
		[t],
	);
	const deviceOptions = useMemo(
		() => detectDeviceName(repairForm.deviceModel),
		[repairForm.deviceModel],
	);
	return (
		<Modal
			title={
				editingRepairId
					? t("repairModal.editRepair")
					: t("repairModal.newRepair")
			}
			open={true}
			onClose={closeRepairModal}
			footer={
				<button
					type="button"
					onClick={submitRepairForm}
					className="md:col-span-2 w-full rounded-md bg-[#6366f1] px-3 py-2 text-sm font-medium text-white"
				>
					{editingRepairId
						? t("repairModal.updateRepair")
						: t("repairModal.createRepair")}
				</button>
			}
		>
			<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
				<div className="md:col-span-2 space-y-2 rounded-lg border border-[#2a2a35] p-2">
					<div className="flex flex-col gap-2 sm:flex-row sm:items-start">
						<div className="relative flex-1 flex flex-col gap-y-2">
							<div>
								<button
									type="button"
									onClick={() => setIsRepairCustomerMenuOpen((prev) => !prev)}
									className={cn(
										"w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-left text-sm",
										uiLanguage === "ar" ? "text-right" : "text-left",
									)}
								>
									{selectedRepairCustomer ? (
										<>
											{selectedRepairCustomer.name} + (
											<span dir="ltr">{selectedRepairCustomer.phone}</span> )
										</>
									) : (
										t("repairModal.selectCustomer")
									)}
								</button>
								{isRepairCustomerMenuOpen ? (
									<div className="absolute left-0 right-0 top-[calc(100%-20px)] z-30 space-y-2 rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2 shadow-lg">
										<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
											<input
												aria-label={t("repairModal.searchByNameOrPhone")}
												value={repairCustomerSearch}
												onChange={(event) =>
													setRepairCustomerSearch(event.target.value)
												}
												placeholder={t("repairModal.searchByNameOrPhone")}
												className="w-full rounded-md border border-[#2a2a35] bg-white dark:bg-main-black px-3 py-2 text-lg!"
											/>
										</label>
										<div className="max-h-36 overflow-auto rounded-md border border-[#2a2a35] dark:bg-main-black bg-white p-1">
											{filteredRepairCustomers.length < 1 ? (
												<p className="px-2 py-1 text-xs text-[#6b7280]">
													{t("repairModal.noCustomerMatches")}
												</p>
											) : (
												filteredRepairCustomers.map((customer) => (
													<button
														key={customer.id}
														type="button"
														onClick={() => {
															setRepairForm((prev) => ({
																...prev,
																customerId: `${customer.id}`,
															}));
															setRepairCustomerSearch("");
															setIsRepairCustomerMenuOpen(false);
															setRepairErrors((prev) => ({
																...prev,
																customerId: "",
															}));
														}}
														className={cn(
															"block w-full rounded px-2 py-1 text-left text-md!",
															(repairForm.customerId as string) ===
																String(customer.id)
																? "bg-main text-white"
																: "text-[#9ca3af] hover:bg-main hover:text-white!",
															uiLanguage === "ar" ? "text-right" : "text-left",
														)}
													>
														{customer.name}
														{" + "}
														<span dir="ltr">({customer.phone})</span>
													</button>
												))
											)}
										</div>
										<div className="flex justify-between mt-4">
											<button
												type="button"
												onClick={() => {
													setRepairCustomerSearch("");
													setIsRepairCustomerMenuOpen(false);
												}}
												className="rounded border border-[#2a2a35] text-white bg-main px-2 py-1 text-md!"
											>
												{t("common.close")}
											</button>
											<button
												type="button"
												onClick={() => {
													setRepairForm((prev) => ({
														...prev,
														customerId: "",
													}));
													setRepairCustomerSearch("");
													setIsRepairCustomerMenuOpen(false);
												}}
												disabled={!repairForm.customerId}
												className="rounded border border-red-800 text-white bg-red-600 px-2 py-1 text-md! disabled:opacity-50"
											>
												{t("common.clear")}
											</button>
										</div>
									</div>
								) : null}
							</div>
							{selectedRepairCustomer ? (
								<p className="text-xs text-[#22c55e]">
									{t("repairModal.selectedCustomer")}{" "}
									{selectedRepairCustomer.name} ({selectedRepairCustomer.phone})
								</p>
							) : (
								<p className="text-xs text-[#6b7280]">
									{t("repairModal.selectCustomerOrAddNew")}
								</p>
							)}
						</div>

						<div>
							<button
								type="button"
								onClick={() => {
									if (isQuickCustomerOpen) {
										setIsQuickCustomerOpen(false);
										setQuickCustomerForm({ ...INITIAL_QUICK_CUSTOMER_FORM });
										setQuickCustomerErrors({});
										return;
									}
									setIsQuickCustomerOpen(true);
									setQuickCustomerErrors({});
								}}
								className={cn(
									"rounded-md border text-white  px-3 py-2 text-md! sm:w-[170px] flex flex-col justify-center items-center",
									isQuickCustomerOpen
										? "bg-red-600 border-red-900"
										: "bg-green-600 border-green-900",
								)}
							>
								{isQuickCustomerOpen ? (
									<>
										<UserX />
										{t("repairModal.cancelNewCustomer")}
									</>
								) : (
									<>
										<UserPlus /> {t("repairModal.addNewCustomer")}
									</>
								)}
							</button>
						</div>
					</div>

					{repairErrors.customerId ? (
						<p className="text-lg text-[#ef4444]">{repairErrors.customerId}</p>
					) : null}
					{isQuickCustomerOpen ? (
						<div className="grid grid-cols-1 gap-2 md:grid-cols-2 rounded-md border border-[#2a2a35] bg-gray-100 dark:bg-black p-2">
							<label className="flex flex-col gap-1 text-md! text-[#9ca3af]">
								<span>{t("repairModal.customerName")}</span>
								<input
									aria-label={t("repairModal.customerName")}
									value={quickCustomerForm.name}
									onChange={(event) =>
										setQuickCustomerForm((prev) => ({
											...prev,
											name: event.target.value,
										}))
									}
									placeholder={t("repairModal.customerName")}
									className="rounded-md border border-gray-00 dark:border-gray-600 bg-white dark:bg-main-black px-3 py-2 text-sm"
								/>
								{quickCustomerErrors.name ? (
									<p className="text-lg text-[#ef4444]">
										{quickCustomerErrors.name}
									</p>
								) : null}
							</label>
							<label className="flex flex-col gap-1 text-md! text-[#9ca3af]">
								<span>{t("common.phone")}</span>
								<input
									aria-label={t("common.phone")}
									value={quickCustomerForm.phone}
									onChange={(event) =>
										setQuickCustomerForm((prev) => ({
											...prev,
											phone: event.target.value,
										}))
									}
									placeholder={t("common.phone")}
									className="rounded-md border border-gray-00 dark:border-gray-600 bg-white dark:bg-main-black px-3 py-2 text-sm"
								/>
								{quickCustomerErrors.phone ? (
									<p className="text-lg text-[#ef4444]">
										{quickCustomerErrors.phone}
									</p>
								) : null}
							</label>

							<label className="flex flex-col gap-1 text-md! text-[#9ca3af]">
								<span>{t("repairModal.emailOptional")}</span>
								<input
									aria-label={t("repairModal.emailOptional")}
									value={quickCustomerForm.email}
									onChange={(event) =>
										setQuickCustomerForm((prev) => ({
											...prev,
											email: event.target.value,
										}))
									}
									placeholder={t("repairModal.emailOptional")}
									className="rounded-md border border-gray-00 dark:border-gray-600 bg-white dark:bg-main-black px-3 py-2 text-sm"
								/>
							</label>
							<label className="flex flex-col gap-1 text-md! text-[#9ca3af]">
								<span>{t("repairModal.addressOptional")}</span>
								<textarea
									aria-label={t("repairModal.addressOptional")}
									value={quickCustomerForm.address}
									onChange={(event) =>
										setQuickCustomerForm((prev) => ({
											...prev,
											address: event.target.value,
										}))
									}
									placeholder={t("repairModal.addressOptional")}
									className="h-10 rounded-md border border-gray-00 dark:border-gray-600 bg-white dark:bg-main-black px-3 py-2 text-sm"
								/>
							</label>
							<button
								type="button"
								onClick={submitQuickCustomerFromRepair}
								className="md:col-span-2 mt-5 rounded-md bg-[#22c55e] px-3 py-2 text-xl! font-medium text-white flex flex-row justify-center items-center gap-2"
							>
								<Save />
								{t("repairModal.saveAndUseThisCustomer")}
							</button>
						</div>
					) : null}
				</div>
				<ComboBox
					label={t("repairModal.searchBrandOrTypeCustom")}
					value={repairForm.deviceBrand}
					onChange={(value) =>
						setRepairForm((prev) => ({
							...prev,
							deviceBrand: value,
						}))
					}
					options={KNOWN_DEVICE_BRANDS}
					placeholder={t("repairModal.searchBrandOrTypeCustom")}
					ariaLabel={t("repairModal.searchBrandOrTypeCustom")}
					error={repairErrors.deviceBrand}
				/>
				<ComboBox
					label={t("repairModal.deviceModel")}
					value={repairForm.deviceModel}
					onChange={(value) =>
						setRepairForm((prev) => ({
							...prev,
							deviceModel: value,
						}))
					}
					options={deviceOptions}
					placeholder={t("repairModal.deviceModel")}
					ariaLabel={t("repairModal.deviceModel")}
					error={repairErrors.deviceModel}
				/>
				<ComboBox
					label={t("repairModal.deviceColor")}
					value={repairForm.deviceColor}
					onChange={(value) =>
						setRepairForm((prev) => ({
							...prev,
							deviceColor: value,
						}))
					}
					options={KNOWN_DEVICE_COLORS}
					placeholder={t("repairModal.deviceColor")}
					ariaLabel={t("repairModal.deviceColor")}
					error={repairErrors.deviceColor}
				/>
				<label className="flex flex-col gap-1 text-md! text-black dark:text-white">
					<span>{t("repairModal.serialNumber")}</span>
					<input
						aria-label={t("repairModal.serialNumber")}
						value={repairForm.serialNumber}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								serialNumber: event.target.value,
							}))
						}
						placeholder={t("repairModal.serialNumber")}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
				</label>
				<label className="md:col-span-2 flex flex-col gap-1 text-md! text-black dark:text-white">
					<span>{t("repairModal.issueDescription")}</span>
					<textarea
						aria-label={t("repairModal.issueDescription")}
						value={repairForm.issueDescription}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								issueDescription: event.target.value,
							}))
						}
						placeholder={t("repairModal.issueDescription")}
						className="h-24 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					{repairErrors.issueDescription ? (
						<p className="text-lg text-[#ef4444]">
							{repairErrors.issueDescription}
						</p>
					) : null}
				</label>
				<div className="md:col-span-2 space-y-2 rounded-lg border border-[#2a2a35] p-2">
					<div className="flex items-center justify-between gap-2">
						<p className="text-md! text-black dark:text-white">
							{t("repairModal.unlockType")}
						</p>
						<div className="flex items-center gap-0 overflow-hidden rounded-lg border border-gray-200 dark:border-gray-900">
							<button
								type="button"
								onClick={() => setRepairCredentialMode("text")}
								className={`rounded-none px-5 py-1 min-w-20 text-[11px] ${
									repairCredentialMode === "text"
										? "bg-[#6366f1] text-white"
										: "dark:text-white text-black bg-gray-100 dark:bg-black"
								}`}
							>
								{t("repairModal.text")}
							</button>
							<button
								type="button"
								onClick={() => setRepairCredentialMode("pattern")}
								className={`rounded-none px-5 py-1 min-w-20 text-[11px] ${
									repairCredentialMode === "pattern"
										? "bg-[#6366f1] text-white z"
										: "text-black dark:text-white bg-gray-100 dark:bg-black"
								}`}
							>
								{t("repairModal.pattern")}
							</button>
						</div>
					</div>
					<div className="space-y-1">
						{repairCredentialMode === "pattern" ? (
							<PatternLockInput
								value={repairForm.passwordPin}
								onChange={(nextPattern) =>
									setRepairForm((prev) => ({
										...prev,
										passwordPin: nextPattern,
									}))
								}
							/>
						) : (
							<input
								aria-label={t("repairModal.pinPassword")}
								value={repairForm.passwordPin}
								onChange={(event) =>
									setRepairForm((prev) => ({
										...prev,
										passwordPin: event.target.value,
									}))
								}
								placeholder={t("repairModal.pinPassword")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						)}
					</div>
				</div>
				<label className="flex flex-col gap-1 text-md! text-black dark:text-white">
					<span>{t("r.priority")}</span>
					<select
						aria-label={t("r.priority")}
						value={repairForm.priority}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								priority: event.target.value as RepairPriority,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					>
						{repairPriorityOptions.map((priority) => (
							<option key={priority} value={priority}>
								{repairPriorityLabel(priority as RepairPriority)}
							</option>
						))}
					</select>
				</label>
				<label className="flex flex-col gap-1 text-md! text-black dark:text-white">
					<span>{t("repairModal.depositPaidNowOptional")}</span>
					<input
						aria-label={t("repairModal.depositPaidNowOptional")}
						type="number"
						step="0.01"
						value={repairForm.deposit}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								deposit: event.target.value,
							}))
						}
						placeholder={t("repairModal.depositPaidNowOptional")}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
				</label>
				<label className="flex flex-col gap-1 text-md! text-black dark:text-white">
					<span>{t("repairModal.estimatedTotalRepairCost")}</span>
					<input
						aria-label={t("repairModal.estimatedTotalRepairCost")}
						type="number"
						step="0.01"
						value={repairForm.estimatedCost}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								estimatedCost: event.target.value,
							}))
						}
						placeholder={t("repairModal.estimatedTotalRepairCost")}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
				</label>
				<label className="flex flex-col gap-1 text-md! text-black dark:text-white">
					<span>{t("r.est.completion")}</span>
					<input
						aria-label={t("r.est.completion")}
						type="datetime-local"
						value={repairForm.estimatedCompletionDate}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								estimatedCompletionDate: event.target.value,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
				</label>
				<label className="flex flex-col gap-1 text-md! text-black dark:text-white">
					<span>{t("repairModal.assignTechnician")}</span>
					<select
						aria-label={t("repairModal.assignTechnician")}
						value={repairForm.assignedTechnicianId}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								assignedTechnicianId: event.target.value,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					>
						<option value="">{t("repairModal.assignTechnician")}</option>
						{technicians.rows.map((tech) => (
							<option key={tech.id} value={tech.id}>
								{tech.name}
							</option>
						))}
					</select>
				</label>

				<label className="md:col-span-2 flex flex-col gap-1 text-md! text-black dark:text-white">
					<span>{t("internal.notes")}</span>
					<textarea
						aria-label={t("internal.notes")}
						value={repairForm.internalNotes}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								internalNotes: event.target.value,
							}))
						}
						placeholder={t("internal.notes")}
						className="h-16 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
				</label>
			</div>
		</Modal>
	);
}

export default memo(AppRepairModal);
