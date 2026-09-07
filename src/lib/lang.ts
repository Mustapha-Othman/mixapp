export type UiLanguage = "en" | "ar";

type TranslationEntry = {
	en: string;
	ar: string;
};

type TranslationNode = {
	[key: string]: TranslationNode | TranslationEntry;
};

export const UI_TRANSLATIONS: TranslationNode = {
	// Add
	add: {
		supplier: { en: "Add Supplier", ar: "إضافة مورد" },
	},

	// Alerts
	alerts: {
		lowStock: { en: "Low Stock Alerts", ar: "تنبيهات انخفاض المخزون" },
		none: { en: "No low stock items.", ar: "مفيش أصناف مخزونها قليل." },
	},

	// All
	all: {
		priorities: { en: "All Priorities", ar: "جميع الأولويات" },
		statuses: { en: "All Statuses", ar: "جميع الحالات" },
		suppliers: { en: "Suppliers", ar: "الموردين" },
		technicians: { en: "All Technicians", ar: "جميع الفنيين" },
	},

	// App
	app: {
		loading: {
			en: "Loading Uno Lite System...",
			ar: "جارٍ التحميل Uno Lite System...",
		},
		title: { en: "Uno Lite System", ar: "Uno Lite System" },
	},

	// Auth
	auth: {
		defaultAccountsHint: {
			en: "Default accounts: admin / 1234 and cashier / 1111.",
			ar: "الحسابات الافتراضية: admin / 1234, cashier / 1111.",
		},
		accountLockedCountdown: {
			en: "Too many failed attempts. You can try again after {time}.",
			ar: "تم إيقاف الدخول مؤقتًا بسبب تكرار المحاولات الخاطئة. يمكنك المحاولة مرة أخرى بعد {time}.",
		},
		pinLogin: { en: "PIN Login", ar: "دخول PIN" },
		pinOptional: { en: "PIN (optional)", ar: "PIN (اختياري)" },
		sessionLocked: { en: "Session Locked", ar: "الجلسة مقفولة" },
		sessionLockedInactivity: {
			en: "Session locked due to inactivity.",
			ar: "الجلسة اتقفلت بسبب عدم النشاط.",
		},
		sessionLockWarning: {
			en: "Screen will lock in 30 seconds due to inactivity.",
			ar: "سيتم قفل الشاشة خلال 30 ثانية بسبب عدم النشاط.",
		},
		sessionUnlocked: { en: "Session unlocked.", ar: "تم فتح الجلسة." },
		lockScreen: { en: "Lock Screen", ar: "قفل الشاشة" },
		stayActive: { en: "Stay Active", ar: "إبقى نشط" },
		signedIn: { en: "Signed in.", ar: "تم تسجيل الدخول." },
		signedOut: { en: "Signed out.", ar: "تم تسجيل الخروج." },
		signOut: { en: "Sign Out", ar: "تسجيل خروج" },
		unlock: { en: "Unlock", ar: "فتح" },
		unlockPos: { en: "Login to app", ar: "دخول البرنامج" },
		username: { en: "Username", ar: "اسم المستخدم" },
	},

	// License
	license: {
		activationRequiredTitle: {
			en: "License Activation Required",
			ar: "مطلوب تفعيل الترخيص",
		},
		trialExpiredTitle: {
			en: "Your trial has ended",
			ar: "انتهت الفترة التجريبية",
		},
		contactSupport: { en: "Contact us on WhatsApp", ar: "تواصل معنا عبر واتساب" },
		trialRemaining: {
			en: "Trial period remaining: {days} day(s).",
			ar: "متبقي في الفترة التجريبية: {days} يوم.",
		},
		machineLabel: { en: "Machine Label", ar: "اسم الجهاز" },
		machineHash: { en: "Machine Hash", ar: "بصمة الجهاز" },
		activationCode: { en: "Activation code", ar: "رمز التفعيل" },
		activationCodePlaceholder: {
			en: "e.g. PFP-ACME-2026-001",
			ar: "مثال: PFP-ACME-2026-001",
		},
		activationEndpoint: {
			en: "Activation endpoint (optional override)",
			ar: "عنوان خادم التفعيل (اختياري)",
		},
		activationEndpointPlaceholder: {
			en: "https://licenses.your-company.com/activate",
			ar: "https://licenses.your-company.com/activate",
		},
		activateOnline: { en: "Activate Online", ar: "تفعيل عبر الإنترنت" },
		saveOfflineChallenge: {
			en: "Activate Offline",
			ar: "تفعيل بدون انترنت",
		},
		importLicenseFile: { en: "Import License File", ar: "استيراد ملف الترخيص" },
		refreshStatus: { en: "Refresh Status", ar: "تحديث الحالة" },
		customer: { en: "Customer", ar: "العميل" },
		licenseId: { en: "License ID", ar: "معرّف الترخيص" },
		expires: { en: "Expires", ar: "ينتهي في" },
		graceEnds: { en: "Grace ends", ar: "ينتهي السماح في" },
		offlineCheckInDue: {
			en: "Online check-in due",
			ar: "موعد التحقق عبر الإنترنت",
		},
		fingerprintScore: {
			en: "Device match score",
			ar: "درجة مطابقة الجهاز",
		},
		features: { en: "Features", ar: "الميزات" },
		latestChallengePreview: {
			en: "Latest challenge preview",
			ar: "معاينة آخر ملف تفعيل بدون انترنت",
		},
		statusSummary: { en: "License Status", ar: "حالة الترخيص" },
		appUsable: { en: "App usable", ar: "التطبيق قابل للاستخدام" },
		reasonLabel: { en: "Reason", ar: "السبب" },
		machine: { en: "Machine", ar: "الجهاز" },
		activationEndpointLabel: {
			en: "Activation endpoint",
			ar: "عنوان خادم التفعيل",
		},
		checkedAt: { en: "Last checked", ar: "آخر تحقق" },
		daysRemaining: { en: "Days remaining", ar: "الأيام المتبقية" },
		notAvailable: {
			en: "No license information available yet.",
			ar: "لا توجد معلومات ترخيص متاحة بعد.",
		},
		yes: { en: "Yes", ar: "نعم" },
		no: { en: "No", ar: "لا" },
		state: {
			active: { en: "Active", ar: "نشط" },
			trial: { en: "Trial", ar: "تجريبي" },
			gracePeriod: { en: "Grace period", ar: "فترة سماح" },
			expired: { en: "Expired", ar: "منتهي" },
			invalid: { en: "Invalid", ar: "غير صالح" },
			unconfigured: { en: "Unconfigured", ar: "غير مهيأ" },
			unlicensed: { en: "Unlicensed", ar: "بدون ترخيص" },
		},
		reason: {
			activationRequired: {
				en: "No valid license is installed for this device.",
				ar: "لا يوجد ترخيص صالح مثبت لهذا الجهاز.",
			},
			machineMismatch: {
				en: "This license was issued for another machine.",
				ar: "تم إصدار هذا الترخيص لجهاز آخر.",
			},
			expired: {
				en: "This license has expired. Renew and import a new license.",
				ar: "انتهت صلاحية هذا الترخيص. جدده ثم استورد ترخيصًا جديدًا.",
			},
			trialExpired: {
				en: "The 30-day trial has ended. Activate the app to continue.",
				ar: "انتهت التجربة لمدة 30 يومًا. فعّل البرنامج للاستمرار.",
			},
			publicKeyMissing: {
				en: "The app is missing a public license verification key.",
				ar: "مفتاح التحقق العام للترخيص مفقود في التطبيق.",
			},
			validationFailed: {
				en: "License validation failed.",
				ar: "فشل التحقق من الترخيص.",
			},
			notYetValid: {
				en: "This license is not yet valid.",
				ar: "هذا الترخيص ليس صالحاً بعد.",
			},
			clockRollback: {
				en: "System clock rollback detected. Synchronization required.",
				ar: "تم اكتشاف تلاعب في وقت النظام. يلزم المزامنة.",
			},
			clockRollbackHint: {
				en: "Your system clock was moved backward. Please connect to the internet to verify the current time and restore access.",
				ar: "تم تقديم وقت النظام للخلف. يرجى الاتصال بالإنترنت للتحقق من الوقت الحالي واستعادة الوصول.",
			},
			offlineCheckInRequired: {
				en: "This license needs an online check-in to continue offline use.",
				ar: "يحتاج هذا الترخيص إلى تحقق عبر الإنترنت لمتابعة الاستخدام بدون إنترنت.",
			},
		},
		toast: {
			supportOpened: { en: "WhatsApp opened.", ar: "تم فتح واتساب." },
			activated: { en: "License activated.", ar: "تم تفعيل الترخيص." },
			challengeSaved: { en: "Challenge file saved.", ar: "تم حفظ ملف التحدي." },
			fileImported: {
				en: "License file imported.",
				ar: "تم استيراد ملف الترخيص.",
			},
			statusRefreshed: {
				en: "License status refreshed.",
				ar: "تم تحديث حالة الترخيص.",
			},
		},
	},

	// Brand
	brand: {
		subtitle: {
			en: "Repair Management",
			ar: "إدارة محلات صيانه الموبايل والتجزئة",
		},
	},

	// Common
	common: {
		nomatching: {
			en: "No matching options. Your custom value will be saved.",
			ar: "لا توجد خيارات مطابقة. سيتم استخدام القيمة المخصصة.",
		},
		backToApp: { en: "backToApp", ar: "رجوع للبرنامج" },
		version: { en: "Version", ar: "إصدار" },
		actions: { en: "Actions", ar: "الإجراءات" },
		add: { en: "Add", ar: "إضافة" },
		amount: { en: "Amount", ar: "المبلغ" },
		brand: { en: "Brand", ar: "الماركة" },
		browse: { en: "Browse", ar: "تصفح" },
		change: { en: "change logo", ar: "تغيير الشعار" },
		cancel: { en: "Cancel", ar: "إلغاء" },
		cancelEdit: { en: "Cancel Edit", ar: "إلغاء التحرير" },
		category: { en: "Category", ar: "فئة" },
		choose: { en: "Choose", ar: "اختيار" },
		clear: { en: "Clear", ar: "مسح" },
		close: { en: "Close", ar: "إغلاق" },
		cost: { en: "Cost", ar: "التكلفة" },
		create: { en: "Create", ar: "إنشاء" },
		customer: { en: "Customer", ar: "عميل" },
		date: { en: "Date", ar: "التاريخ" },
		delete: { en: "Delete", ar: "حذف" },
		description: { en: "Description", ar: "وصف" },
		edit: { en: "Edit", ar: "تعديل" },
		email: { en: "Email", ar: "بريد إلكتروني" },
		exportCsv: { en: "Export CSV", ar: "تصدير CSV" },
		exportPdf: { en: "Export PDF", ar: "تصدير PDF" },
		image: { en: "Image", ar: "صورة" },
		importCsv: { en: "Import CSV", ar: "استيراد CSV" },
		name: { en: "Name", ar: "اسم" },
		next: { en: "Next", ar: "التالي" },
		notes: { en: "Notes", ar: "ملاحظات" },
		page: { en: "Page", ar: "الصفحة" },
		phone: { en: "Phone", ar: "رقم الموبايل" },
		prev: { en: "Prev", ar: "السابق" },
		remove: { en: "Remove", ar: "إزالة" },
		refund: { en: "Refund", ar: "استرجاع" },
		save: { en: "Save", ar: "حفظ" },
		saving: { en: "Saving...", ar: "جاري الحفظ..." },
		search: { en: "Search", ar: "بحث" },
		sell: { en: "Sell", ar: "بيع" },
		sku: { en: "SKU", ar: "SKU" },
		status: { en: "Status", ar: "الحالة" },
		supplier: { en: "Supplier", ar: "المورد" },
		total: { en: "Total", ar: "المجموع" },
		type: { en: "Type", ar: "النوع" },
		upload: { en: "Upload", ar: "رفع" },
		receiptToPaid: {
			en: "Make Paid ?",
			ar: "تم الدفع؟",
		},
		cash: { en: "Cash", ar: "نقدي" },
		card: { en: "Credit Card", ar: "بطاقة" },
		transfer: { en: "Transfer", ar: "تحويل" },
		mobile: { en: "Mobile Cash", ar: "تحويل كاش" },
		other: { en: "Other", ar: "آخري" },
	},

	// Customers
	customers: {
		outstandingdebit: { en: "Outstanding debit", ar: "ديون مستحقة" },
		address: { en: "Address", ar: "عنوان" },
		createCustomer: { en: "Create Customer", ar: "إنشاء عميل" },
		customerCreated: { en: "Customer created.", ar: "تم إنشاء العميل." },
		customerDeleted: { en: "Customer deleted.", ar: "تم حذف العميل." },
		customerProfile: { en: "Customer Profile", ar: "الملف الشخصي للعميل" },
		customerUpdated: { en: "Customer updated.", ar: "تم تحديث العميل." },
		defaultCustomerCannotBeDeleted: {
			en: "The default walk-in customer cannot be deleted because it is required for walk-in sales.",
			ar: "لا يمكن حذف عميل البيع السريع الافتراضي لأنه مطلوب لفواتير البيع بدون عميل محدد.",
		},
		defaultCustomerCannotBeModified: {
			en: "The default walk-in customer cannot be modified.",
			ar: "لا يمكن تعديل عميل البيع السريع الافتراضي.",
		},
		deleteCustomer: { en: "Delete Customer", ar: "حذف العميل" },
		deleteCustomerConfirm: {
			en: "Delete customer?",
			ar: "هل تريد حذف العميل؟",
		},
		editCustomer: { en: "Edit Customer", ar: "تحرير العميل" },
		lastVisit: { en: "Last Visit", ar: "الزيارة الأخيرة" },
		lifetimeSpend: { en: "Lifetime Spend", ar: "الانفاق منذ التسجيل" },
		loyaltyPoints: { en: "Loyalty Points", ar: "نقاط الولاء" },
		openInvoice: { en: "Open Invoice", ar: "فتح الفاتورة" },
		openRepairJob: { en: "Open Repair", ar: "فتح الصيانة" },
		purchaseHistory: { en: "Purchase History", ar: "سجل الشراء" },
		repairHistory: { en: "Repair History", ar: "سجل الصيانة" },
		selectCustomerRow: {
			en: "Select a customer row to view full profile.",
			ar: "اختار صف عميل عشان تشوف الملف الكامل.",
		},
		totalRepairs: { en: "Total Repairs", ar: "إجمالي الإصلاحات" },
		totalInvoices: { en: "Total Invoices", ar: "إجمالي الفواتير" },
		totalSpent: { en: "Total Spent", ar: "إجمالي الإنفاق" },
		updateCustomer: { en: "Update Customer", ar: "تحديث العميل" },
	},

	// Dashboard
	dashboard: {
		activeRepairs: { en: "Active Repairs", ar: "الإصلاحات النشطة" },
		avg: { en: "Avg", ar: "متوسط" },
		businessStatus: { en: "Business Status", ar: "حالة النشاط" },
		cashPositionAndAlerts: {
			en: "Cash Position And Alerts",
			ar: "الموقف النقدي والتنبيهات",
		},
		cashPositionNow: { en: "Cash Position Now", ar: "الوضع النقدي الآن" },
		cashNegativeHint: {
			en: "Cash position is negative. Review cash flow and expenses now.",
			ar: "الوضع النقدي بالسالب. راجع التدفق النقدي والمصروفات فورًا.",
		},
		cashLowBufferHint: {
			en: "Cash buffer is low. Monitor spending closely today.",
			ar: "الاحتياطي النقدي منخفض. راقب المصروفات بدقة اليوم.",
		},
		cashHealthyHint: {
			en: "Cash position is stable.",
			ar: "الوضع النقدي مستقر.",
		},
		critical: { en: "Critical", ar: "حرج" },
		each: { en: "Each", ar: "كل" },
		expenses: { en: "Expenses", ar: "المصروفات" },
		expensesThisMonthVsLastMonth: {
			en: "Expenses This Month Vs Last Month",
			ar: "النفقات هذا الشهر مقابل الشهر الماضي",
		},
		healthy: { en: "Healthy", ar: "جيد" },
		income: { en: "Income", ar: "الدخل" },
		lowStockAlerts: { en: "Low Stock Alerts", ar: "تنبيهات انخفاض المخزون" },
		margin: { en: "Margin", ar: "الهامش" },
		noSalesWeek: { en: "No Sales Week", ar: "مفيش مبيعات الأسبوع ده" },
		noTransactionsYet: { en: "No Transactions Yet", ar: "لسه مفيش معاملات." },
		outstandingRepairValue: {
			en: "Outstanding Repair Value",
			ar: "قيمة الصيانة المعلقة",
		},
		outstandingHighHint: {
			en: "Outstanding repair value is high. Prioritize closing ready jobs.",
			ar: "قيمة الصيانة المعلقة مرتفعة. أعطِ أولوية لإنهاء وتسليم الأجهزة الجاهزة.",
		},
		outstandingMonitorHint: {
			en: "Outstanding repair value is moderate. Keep delivery flow active.",
			ar: "قيمة الصيانة المعلقة متوسطة. حافظ على تدفق التسليم.",
		},
		outstandingHealthyHint: {
			en: "Outstanding repair value is under control.",
			ar: "قيمة الصيانة المعلقة تحت السيطرة.",
		},
		actionReviewCashFlow: {
			en: "Review today cash in/out and reduce non-essential expenses.",
			ar: "راجع الداخل والخارج النقدي اليوم وقلّل المصروفات غير الأساسية.",
		},
		actionFollowUpRepairs: {
			en: "Contact customers for ready jobs and speed up handover.",
			ar: "تواصل مع العملاء للأجهزة الجاهزة وسرّع التسليم.",
		},
		actionReorderStock: {
			en: "Create replenishment purchase orders for top-risk items.",
			ar: "أنشئ أوامر شراء توريد للأصناف الأعلى خطورة.",
		},
		noPriorityActions: {
			en: "No priority actions right now.",
			ar: "لا توجد إجراءات ذات أولوية حاليًا.",
		},
		prioritySortedCriticalFirst: {
			en: "Sorted by priority (critical first)",
			ar: "مرتبة حسب الأولوية (الحالات الحرجة أولاً)",
		},
		readyToday: { en: "Ready Today", ar: "جاهز اليوم" },
		recentTransactions: {
			en: "Recent Transactions",
			ar: "المعاملات الأخيرة",
		},
		recommendedActions: {
			en: "Recommended Actions",
			ar: "إجراءات مقترحة",
		},
		statusTrend7Days: {
			en: "Status Trend (7 Days)",
			ar: "اتجاه الحالة (7 أيام)",
		},
		statusTrendHint: {
			en: "Built from daily backend snapshots for cash, outstanding repairs, and low-stock pressure.",
			ar: "مبني على لقطات يومية من الخادم للكاش والصيانة المعلقة وضغط نقص المخزون.",
		},
		noStatusTrendData: {
			en: "No status trend data yet.",
			ar: "لا توجد بيانات اتجاه للحالة حتى الآن.",
		},
		revenue: { en: "Revenue", ar: "الإيراد" },
		revenueThisMonthVsLastMonth: {
			en: "Revenue This Month Vs Last Month",
			ar: "الإيرادات هذا الشهر مقابل الشهر الماضي",
		},
		thisMonth: { en: "This Month", ar: "الشهر ده" },
		lastMonth: { en: "Last Month", ar: "الشهر اللي فات" },
		todayProfit: { en: "Today Profit", ar: "ربح النهاردة" },
		todayRevenue: { en: "Today Revenue", ar: "إيراد النهاردة" },
		top5SellingProductsWeek: {
			en: "Top5 Selling Products Week",
			ar: "أعلى 5 منتجات مبيعًا الأسبوع ده",
		},
		transactions: { en: "Transactions", ar: "المعاملات" },
		units: { en: "Units", ar: "الوحدات" },
		valueAtRisk: { en: "Value At Risk", ar: "القيمة المعرضة للخطر" },
		vsYesterday: { en: "Vs Yesterday", ar: "مقابل أمس" },
		watch: { en: "Watch", ar: "مراقبة" },
		stockCriticalHint: {
			en: "Low-stock pressure is high. Reorder top-risk items immediately.",
			ar: "ضغط نقص المخزون مرتفع. أعد طلب الأصناف الأعلى خطورة فورًا.",
		},
		stockMonitorHint: {
			en: "Low-stock alerts exist. Plan replenishment soon.",
			ar: "يوجد تنبيهات نقص مخزون. خطّط لإعادة التوريد قريبًا.",
		},
		stockHealthyHint: {
			en: "No low-stock pressure right now.",
			ar: "لا يوجد ضغط نقص مخزون حاليًا.",
		},
	},

	// Diagnosis
	diagnosis: {
		repair: { en: "Diagnosis", ar: "تشخيص" },
	},

	// Expenses
	expenses: {
		addExpense: { en: "Add Expense", ar: "أضف النفقات" },
		addNewCategory: { en: "Add New Category", ar: "إضافة فئة جديدة" },
		allCategories: { en: "All Categories", ar: "جميع الفئات" },
		averageExpense: { en: "Average Expense", ar: "متوسط المصروف" },
		categoryAlreadyExists: {
			en: "This category already exists.",
			ar: "هذه الفئة موجودة بالفعل.",
		},
		categoryCreateFailed: {
			en: "Could not add the category. Try again.",
			ar: "تعذر إضافة الفئة، حاول مرة أخرى.",
		},
		categoryNameRequired: {
			en: "Category name is required.",
			ar: "اسم الفئة مطلوب.",
		},
		clearFilters: { en: "Clear Filters", ar: "مسح الفلاتر" },
		deleteExpense: { en: "Delete Expense", ar: "حذف المصروف" },
		categoryTotals: {
			en: "Category Totals",
			ar: "إجماليات الفئة",
		},
		distributionByCategory: {
			en: "Distribution by Category",
			ar: "توزيع المصروفات حسب البند",
		},
		editExpense: { en: "Edit Expense", ar: "تعديل المصروف" },
		expenseDetails: { en: "Expense Details", ar: "تفاصيل المصروف" },
		categoryRent: { en: "Rent", ar: "إيجار" },
		categoryUtilities: { en: "Utilities", ar: "مرافق" },
		categorySupplies: { en: "Supplies", ar: "مستلزمات" },
		categorySalary: { en: "Salary", ar: "مرتبات" },
		categoryEquipment: { en: "Equipment", ar: "معدات" },
		categoryMarketing: { en: "Marketing", ar: "تسويق" },
		categoryOther: { en: "Other", ar: "أخرى" },
		deleteExpenseConfirm: {
			en: "Delete this expense?",
			ar: "هل تريد حذف هذه النفقات؟",
		},
		expenseDeleted: { en: "Expense deleted.", ar: "تم حذف النفقة." },
		expenseSaved: { en: "Expense saved.", ar: "تم حفظ النفقات." },
		expenseUpdated: { en: "Expense updated.", ar: "تم تحديث المصروف." },
		filteredTotal: { en: "Filtered Total", ar: "الإجمالي حسب الفلاتر" },
		noExpenses: { en: "No expenses found.", ar: "لا توجد مصروفات." },
		newCategoryName: { en: "New category name", ar: "اسم الفئة الجديدة" },
		monthlyCategoryTotals: {
			en: "Monthly Category Totals",
			ar: "إجماليات الفئة الشهرية",
		},
		noExpenseDataCurrentMonth: {
			en: "No expense data for the current month.",
			ar: "مفيش بيانات مصروفات للشهر ده.",
		},
		noExpenseDataFilter: {
			en: "No expense data found for this selection.",
			ar: "لا توجد بيانات مصروفات لهذا الاختيار.",
		},
		receiptImagePathOptional: {
			en: "Receipt image path (optional)",
			ar: "مسار صورة الاستلام (اختياري)",
		},
		saveExpense: { en: "Save Expense", ar: "حفظ النفقات" },
		searchPlaceholder: {
			en: "Search description or notes",
			ar: "ابحث في الوصف أو الملاحظات",
		},
		topCategory: { en: "Top Category", ar: "أعلى بند مصروف" },
		totalOperations: { en: "Operations", ar: "عدد العمليات" },
		validationCategoryRequired: {
			en: "Choose an expense category.",
			ar: "يجب اختيار بند المصروف.",
		},
		validationDateRequired: {
			en: "Choose an expense date.",
			ar: "يجب اختيار تاريخ المصروف.",
		},
		validationValidAmount: {
			en: "Enter a valid amount.",
			ar: "يجب إدخال مبلغ صحيح.",
		},
	},

	// Generate
	generate: {
		invoice: { en: "Generate Invoice", ar: "إنشاء الفاتورة" },
	},

	// Internal
	internal: {
		notes: { en: "Internal Notes", ar: "ملاحظات داخلية" },
	},

	// Inventory
	inventory: {
		addInventoryItem: { en: "Add Inventory Item", ar: "أضف صنف جديد للمخزن" },
		addItem: { en: "Add Item", ar: "صنف جديد" },
		adjust: { en: "Adjust", ar: "تعديل" },
		allCategories: { en: "All Categories", ar: "جميع: الفئات" },
		allSuppliers: { en: "All Suppliers", ar: "جميع: الموردين" },
		allTypes: { en: "All Types", ar: "جميع: الأنواع" },
		typeForSale: { en: "For Sale", ar: "خارجي" },
		typeInternalUse: { en: "Internal Use", ar: "داخلي" },
		typeForSaleAndInternalUse: {
			en: "For Sale + Internal Use",
			ar: "داخلي وخارجي",
		},
		autoDefaultCategory: {
			en: "Auto (default category)",
			ar: "تلقائي (الفئة الافتراضية)",
		},
		barcode: { en: "Barcode", ar: "الباركود" },
		barcodeLabel: { en: "Barcode Label", ar: "ملصق باركود" },
		barcodeOptional: { en: "Barcode (optional)", ar: "الباركود (اختياري)" },
		cameraNotAvailableOnDevice: {
			en: "Camera is not available on this device.",
			ar: "الكاميرا غير متوفرة على هذا الجهاز.",
		},
		cameraPreviewNotReady: {
			en: "Camera preview is not ready yet.",
			ar: "معاينة الكاميرا ليست جاهزة بعد.",
		},
		cancelCamera: { en: "Cancel Camera", ar: "إلغاء الكاميرا" },
		capturedImagePreview: {
			en: "Captured image preview",
			ar: "معاينة الصورة الملتقطة",
		},
		capturedProduct: { en: "Captured product", ar: "المنتج الملتقط" },
		captureImageFirst: {
			en: "Capture an image first.",
			ar: "صوّر صورة الأول.",
		},
		capturePhoto: { en: "Capture Photo", ar: "التقاط الصورة" },
		chooseImage: { en: "Choose Image", ar: "اختر الصورة" },
		closeWebcam: { en: "Close Webcam", ar: "اقفل كاميرا الويب" },
		createItem: { en: "Create Item", ar: "إنشاء عنصر" },
		deleteItemConfirm: {
			en: "Delete inventory item",
			ar: "حذف عنصر المخزون",
		},
		dragFrameToMove: {
			en: "Drag the frame to move. Drag the green corner to resize.",
			ar: "اسحب الإطار للتحرك. اسحب الزاوية الخضراء لتغيير حجمها.",
		},
		editInventoryItem: { en: "Edit Inventory Item", ar: "تحرير عنصر المخزون" },
		imageFilePath: { en: "Image file path", ar: "مسار ملف الصورة" },
		inventoryCsvImported: {
			en: "Inventory CSV imported.",
			ar: "تم استيراد ملف CSV للمخزون.",
		},
		inventoryExportedCsv: {
			en: "Inventory exported as CSV.",
			ar: "تم تصدير المخزون كـ CSV.",
		},
		inventoryItemCreated: {
			en: "Inventory item created.",
			ar: "تم إنشاء عنصر المخزون.",
		},
		inventoryItemDeleted: {
			en: "Inventory item deleted.",
			ar: "تم حذف عنصر المخزون.",
		},
		inventoryItemUpdated: {
			en: "Inventory item updated.",
			ar: "تم تحديث عنصر المخزون.",
		},
		inventoryPreview: { en: "Inventory preview", ar: "معاينة المخزون" },
		label: { en: "Label", ar: "ملصق" },
		costPrice: { en: "Cost Price", ar: "سعر التكلفة" },
		lastPriceChange: { en: "Last Price Change", ar: "آخر تغيير سعر" },
		priceChangeReason: { en: "Price Change Reason", ar: "سبب تغيير السعر" },
		priceChangeReasonHint: {
			en: "Optional. If left empty, the default reason will be used.",
			ar: "اختياري. لو تركته فارغًا سيتم استخدام السبب الافتراضي.",
		},
		priceHistory: { en: "Price History", ar: "سجل الأسعار" },
		priceHistoryLoading: {
			en: "Loading price history...",
			ar: "جارٍ تحميل سجل الأسعار...",
		},
		priceHistoryEmpty: {
			en: "No price changes yet.",
			ar: "لا توجد تغييرات أسعار بعد.",
		},
		priceHistoryExportedCsv: {
			en: "Price history exported as CSV.",
			ar: "تم تصدير سجل الأسعار كـ CSV.",
		},
		priceHistoryPrinted: {
			en: "Price history sent to printer.",
			ar: "تم إرسال سجل الأسعار إلى الطابعة.",
		},
		manualInlineDecrement: {
			en: "Manual inline decrement",
			ar: "تقليل يدوي مباشر",
		},
		manualInlineIncrement: {
			en: "Manual inline increment",
			ar: "زيادة يدوية مباشرة",
		},
		minQty: { en: "Min Qty", ar: "الحد الأدنى للكمية" },
		minQuantity: { en: "Min quantity", ar: "الحد الأدنى للكمية" },
		model: { en: "Model", ar: "نموذج" },
		noImage: { en: "No image", ar: "مفيش صورة" },
		placeBarcodeInsideGreenFrame: {
			en: "Place barcode inside the green frame (10-20 cm from camera).",
			ar: "ضع الباركود داخل الإطار الأخضر (10-20 سم من الكاميرا).",
		},
		printLabel: { en: "Print Label", ar: "طباعة الملصق" },
		productImageCaptured: {
			en: "Product image captured.",
			ar: "تم التقاط صورة المنتج.",
		},
		quantity: { en: "Quantity", ar: "كمية" },
		resetCrop: { en: "Reset Crop", ar: "إعادة ضبط القص" },
		resizeCrop: { en: "Resize crop", ar: "تغيير حجم القص" },
		retake: { en: "Retake", ar: "إعادة الالتقاط" },
		retailPrice: { en: "Retail Price", ar: "سعر البيع" },
		savePhoto: { en: "Save Photo", ar: "حفظ الصورة" },
		stockDecreased: { en: "Stock decreased.", ar: "انخفض المخزون." },
		stockIncreased: { en: "Stock increased.", ar: "زاد المخزون." },
		stockQty: { en: "Stock Qty", ar: "كمية المخزون" },
		stopScanner: { en: "Stop Scanner", ar: "إيقاف الماسح الضوئي" },
		supplierOptional: { en: "Supplier (optional)", ar: "المورد (اختياري)" },
		unableToCaptureImageFromWebcam: {
			en: "Unable to capture image from webcam.",
			ar: "غير قادر على التقاط الصورة من كاميرا الويب.",
		},
		unableToOpenWebcamForProductImage: {
			en: "Unable to open webcam for product image.",
			ar: "غير قادر على فتح كاميرا الويب لصورة المنتج.",
		},
		updateItem: { en: "Update Item", ar: "تحديث الصنف" },
		useWebcam: { en: "Use Webcam", ar: "استخدم كاميرا الويب" },
		webcamCaptureOptionalAdjustCrop: {
			en: "Webcam capture is optional. Adjust crop, then capture.",
			ar: "تصوير كاميرا الويب اختياري. ظبط القص وبعدين صوّر.",
		},
	},

	// Invoices
	invoices: {
		DebitSettled: { en: "Debit Settled", ar: "دين مدفوع" },
		DebitOpen: { en: "Debit Open", ar: "فاتوره مدان" },
		allStatuses: { en: "All Statuses", ar: "جميع الحالات" },
		allTypes: { en: "All Types", ar: "جميع الأنواع" },
		amountPaid: { en: "Amount paid", ar: "المبلغ المدفوع" },
		cashier: { en: "Cashier", ar: "كاشير" },
		createInvoice: { en: "Create Invoice", ar: "إنشاء فاتورة" },
		customerOptionalIfLinked: {
			en: "Customer (optional if linked)",
			ar: "العميل (اختياري إذا كان مرتبطًا)",
		},
		deleteInvoiceConfirm: {
			en: "Delete invoice?",
			ar: "هل تريد حذف الفاتورة؟",
		},
		due: { en: "Due", ar: "المستحق" },
		dueDate: { en: "Due Date", ar: "تاريخ الاستحقاق" },
		editInvoice: { en: "Edit Invoice", ar: "تحرير الفاتورة" },
		generatePdf: { en: "Generate PDF", ar: "إنشاء PDF" },
		invoiceCreated: { en: "Invoice created.", ar: "تم إنشاء الفاتورة." },
		invoiceDeleted: { en: "Invoice deleted.", ar: "تم حذف الفاتورة." },
		invoiceDetail: { en: "Invoice Detail", ar: "تفاصيل الفاتورة" },
		invoiceNumber: { en: "Invoice #", ar: "فاتورة #" },
		invoiceNotes: { en: "Invoice notes", ar: "ملاحظات الفاتورة" },
		invoiceNotesPlaceholder: {
			en: "Write any notes that should appear on this invoice",
			ar: "اكتب أي ملاحظات تريد ظهورها في الفاتورة",
		},
		invoiceNotFoundForBarcode: {
			en: "No invoice matches this barcode.",
			ar: "لا توجد فاتورة مطابقة لهذا الباركود.",
		},
		invoiceOpenedFromBarcode: {
			en: "Invoice opened from barcode.",
			ar: "تم فتح الفاتورة من الباركود.",
		},
		invoicePdfGenerated: {
			en: "Invoice PDF generated.",
			ar: "تم إنشاء فاتورة PDF.",
		},
		cannotRefundVoidInvoice: {
			en: "Cannot refund a void invoice.",
			ar: "لا يمكن استرجاع فاتورة ملغاة.",
		},
		cannotDeleteSaleInvoiceDirectly: {
			en: "You cannot delete a sale invoice directly. Use sale void/return so inventory, debts, and reports are updated together.",
			ar: "لا يمكن حذف فاتورة بيع مباشرة. استخدم إلغاء/مرتجع البيع حتى يتم تحديث المخزون والديون والتقارير معاً.",
		},
		invoiceStatusUpdated: {
			en: "Invoice status updated.",
			ar: "تم تحديث حالة الفاتورة.",
		},
		invoiceUpdated: { en: "Invoice updated.", ar: "تم تحديث الفاتورة." },
		manualType: { en: "Manual", ar: "يدوي" },
		pdf: { en: "PDF", ar: "PDF" },
		reprint: { en: "Reprint", ar: "إعادة الطباعة" },
		repairOptional: { en: "Repair (optional)", ar: "صيانة (اختياري)" },
		repairType: { en: "Repair", ar: "صيانة" },
		scanBarcodeHint: {
			en: "Scan this barcode on the invoices page to open the invoice.",
			ar: "امسح هذا الباركود من صفحة الفواتير لفتح الفاتورة.",
		},
		scanBarcodeTitle: { en: "Quick invoice lookup", ar: "استرجاع الفاتورة بسرعة" },
		saleOptional: { en: "Sale (optional)", ar: "البيع (اختياري)" },
		saleType: { en: "Sale", ar: "بيع" },
		refundAmountPrompt: {
			en: "Enter refund amount",
			ar: "أدخل مبلغ الاسترجاع",
		},
		refundAmountInvalid: {
			en: "Refund amount must be greater than zero.",
			ar: "مبلغ الاسترجاع يجب أن يكون أكبر من صفر.",
		},
		refundAmountExceedsPaid: {
			en: "Refund amount cannot exceed paid amount.",
			ar: "مبلغ الاسترجاع لا يمكن أن يتجاوز المبلغ المدفوع.",
		},
		refundReasonOptional: {
			en: "Refund reason (optional)",
			ar: "سبب الاسترجاع (اختياري)",
		},
		refundPinPrompt: {
			en: "Enter your current PIN to confirm refund",
			ar: "أدخل PIN الحالي لتأكيد عملية الاسترجاع",
		},
		refundSaleConfirm: {
			en: "Refund this sale invoice",
			ar: "استرجاع فاتورة البيع هذه",
		},
		refundRepairConfirm: {
			en: "Refund repair payment amount",
			ar: "استرجاع مبلغ دفعة الصيانة",
		},
		refundSelectedItems: {
			en: "Refund Selected Items",
			ar: "استرجاع جزئي",
		},
		selectItemsToRefund: {
			en: "Select sale items and quantities to refund.",
			ar: "حدد عناصر البيع والكميات المطلوب استرجاعها.",
		},
		availableToRefund: {
			en: "Available to refund",
			ar: "المتاح للاسترجاع",
		},
		returnedAlready: {
			en: "Returned already",
			ar: "تم استرجاعه سابقًا",
		},
		partiallyRefunded: {
			en: "Partially refunded",
			ar: "مرتجع جزئيًا",
		},
		fullyRefunded: {
			en: "Fully refunded",
			ar: "مرتجع بالكامل",
		},
		hasRefundedItems: {
			en: "Has refunded items",
			ar: "يحتوي على عناصر مرتجعه",
		},
		refundQuantity: {
			en: "Refund quantity",
			ar: "كمية الاسترجاع",
		},
		refundPreview: {
			en: "Refund preview",
			ar: "معاينة الاسترجاع",
		},
		refundSelectedSubtotal: {
			en: "Selected subtotal",
			ar: "إجمالي العناصر المحددة",
		},
		refundDiscountShare: {
			en: "Discount share",
			ar: "نصيب الخصم",
		},
		refundCalculatedAmount: {
			en: "Refund amount",
			ar: "مبلغ الاسترجاع",
		},
		refundNextInvoiceTotal: {
			en: "New invoice total",
			ar: "إجمالي الفاتورة بعد الاسترجاع",
		},
		saleRefunded: {
			en: "Sale refunded.",
			ar: "تم استرجاع عملية البيع.",
		},
		selectedItemsRefunded: {
			en: "Selected items refunded.",
			ar: "تم استرجاع العناصر المحددة.",
		},
		repairRefunded: {
			en: "Repair payment refunded.",
			ar: "تم استرجاع دفعة الصيانة.",
		},
		noPaidAmountToRefund: {
			en: "No paid amount is available to refund.",
			ar: "لا يوجد مبلغ مدفوع متاح للاسترجاع.",
		},
		refundAvailableForSaleOrRepairOnly: {
			en: "Refund is only available for sale or repair invoices.",
			ar: "الاسترجاع متاح فقط لفواتير البيع أو الصيانة.",
		},
		selectInvoiceRow: {
			en: "Select an invoice row to view details.",
			ar: "اختار صف الفاتورة عشان تشوف التفاصيل.",
		},
		subtotal: { en: "Subtotal", ar: "المجموع الفرعي" },
		taxRatePercent: { en: "Tax rate %", ar: "معدل الضريبة %" },
		updateInvoice: { en: "Update Invoice", ar: "تحديث الفاتورة" },
	},

	// Lang
	lang: {
		ar: { en: "Arabic", ar: "العربية" },
		en: { en: "English", ar: "الإنجليزية" },
	},

	// Modal
	modal: {
		close: { en: "Close", ar: "إغلاق" },
	},

	// Main
	main: {
		amountDue: { en: "Amount Due", ar: "المبلغ المستحق" },
		activityLogExportedToCsv: {
			en: "Activity log exported to CSV.",
			ar: "تم تصدير سجل الأنشطة إلى CSV.",
		},
		activityLogViewed: {
			en: "Activity log viewed.",
			ar: "تم عرض سجل النشاط.",
		},
		applicationConfigurationUpdated: {
			en: "Application configuration updated.",
			ar: "تم تحديث تكوين التطبيق.",
		},
		barcodeLabelPrinted: {
			en: "Barcode label printed.",
			ar: "طباعة ملصق الباركود.",
		},
		barcodeLabelPrintedForName: {
			en: 'Barcode label printed for "{name}".',
			ar: 'ملصق باركود مطبوع لـ "{name}".',
		},
		cashierActivityDashboardViewed: {
			en: "Cashier activity dashboard viewed.",
			ar: "تم عرض لوحة معلومات نشاط الكاشير.",
		},
		changedBy: { en: "Changed By", ar: "تم التغيير بواسطة" },
		csv: { en: "CSV", ar: "CSV" },
		currencyWithValue: { en: "Currency: {value}", ar: "العملة: {value}" },
		exportActivityLogCsv: {
			en: "Export Activity Log CSV",
			ar: "تصدير سجل النشاط CSV",
		},
		exportInventoryCsv: {
			en: "Export Inventory CSV",
			ar: "تصدير المخزون CSV",
		},
		exportInventoryPriceHistoryCsv: {
			en: "Export Inventory Price History CSV",
			ar: "تصدير سجل أسعار المخزون CSV",
		},
		exportInvoicePdf: { en: "Export Invoice PDF", ar: "تصدير الفاتورة PDF" },
		exportRefundReceiptPdf: {
			en: "Export Refund Receipt PDF",
			ar: "تصدير إيصال المرتجع PDF",
		},
		exportNamedReport: {
			en: "Export {reportTitle}",
			ar: "تصدير {reportTitle}",
		},
		exportRepairTicketPdf: {
			en: "Export Repair Ticket PDF",
			ar: "تصدير تذكرة الصيانة PDF",
		},
		exportReportCsv: { en: "Export Report CSV", ar: "تصدير التقرير CSV" },
		exportReportPdf: { en: "Export Report PDF", ar: "تصدير التقرير PDF" },
		field: { en: "Field", ar: "حقل" },
		generatedWithValue: { en: "Generated: {value}", ar: "تم الإنشاء: {value}" },
		generatedAt: { en: "Generated at", ar: "تم إنشاؤها في" },
		importInventoryCsv: {
			en: "Import Inventory CSV",
			ar: "استيراد المخزون CSV",
		},
		images: { en: "Images", ar: "الصور" },
		invalidMediaPath: {
			en: "Invalid media path.",
			ar: "مسار الوسائط غير صالح.",
		},
		invalidMediaRequest: {
			en: "Invalid media request.",
			ar: "طلب الوسائط غير صالح.",
		},
		invoiceExportedPdf: {
			en: "Invoice exported as PDF.",
			ar: "تم تصدير الفاتورة كـ PDF.",
		},
		issue: { en: "Issue", ar: "مشكلة" },
		mediaFileNotFound: {
			en: "Media file not found.",
			ar: "لم يتم العثور على ملف الوسائط.",
		},
		menuEdit: { en: "Edit", ar: "تعديل" },
		menuFile: { en: "File", ar: "ملف" },
		menuAbout: { en: "About", ar: "حول البرنامج" },
		menuFocusSearch: { en: "Focus Search", ar: "بحث التركيز" },
		menuCommandPalette: { en: "Global Search", ar: "البحث العام" },
		menuNewRecord: { en: "New Record", ar: "سجل جديد" },
		menuNewCustomer: { en: "New Customer", ar: "عميل جديد" },
		menuNewDebt: { en: "New Debt", ar: "دين جديد" },
		menuNewExpense: { en: "New Expense", ar: "مصروف جديد" },
		menuNewMaintenance: { en: "New Maintenance Request", ar: "صيانة جديدة" },
		menuNewProduct: { en: "New Product", ar: "منتج جديد" },
		menuNewPurchaseOrder: { en: "New Purchase Order", ar: "طلب شراء جديد" },
		menuNewSale: { en: "New Sale", ar: "بيع جديد" },
		menuNewSupplier: { en: "New Supplier", ar: "مورد جديد" },
		menuQuickActions: { en: "Quick Actions", ar: "إجراءات سريعة" },
		menuQuit: { en: "Quit", ar: "خروج" },
		menuReports: { en: "Reports", ar: "التقارير" },
		menuSettings: { en: "Settings", ar: "الإعدادات" },
		menuView: { en: "View", ar: "عرض" },
		menuWindow: { en: "Window", ar: "نافذة" },
		noPartsUsedYet: { en: "No parts used yet.", ar: "لسه مفيش قطع مستخدمة." },
		paid: { en: "Paid", ar: "مدفوع" },
		pageOfTotal: { en: "Page {page} of {total}", ar: "صفحة {page} من {total}" },
		part: { en: "Part", ar: "جزء" },
		posConfig: { en: "POS Config", ar: "إعدادات POS" },
		posTaxRate: { en: "POS Tax Rate", ar: "معدل ضريبة POS" },
		posTaxRateChanged: {
			en: "POS tax rate changed.",
			ar: "تم تغيير معدل ضريبة POS.",
		},
		paymentStatus: { en: "Payment Status", ar: "حالة الدفع" },
		pdf: { en: "PDF", ar: "PDF" },
		priority: { en: "Priority", ar: "أولوية" },
		repair: { en: "Repair", ar: "صيانة" },
		repairTicketExportedPdf: {
			en: "Repair ticket exported as PDF.",
			ar: "تم تصدير تذكرة الإصلاح كـ PDF.",
		},
		reportExportedWithTypeAndFormat: {
			en: "Report exported ({reportType}, {format}).",
			ar: "تم تصدير التقرير ({reportType}، {format}).",
		},
		repairTicket: { en: "Repair Ticket", ar: "تذكرة الصيانة" },
		report: { en: "Report", ar: "تقرير" },
		reportViewedWithType: {
			en: "{reportType} viewed.",
			ar: "تمت مشاهدة {reportType}.",
		},
		receiptSentToPrinter: {
			en: "Receipt sent to printer.",
			ar: "تم إرسال الإيصال إلى الطابعة.",
		},

		refundReceiptPrinted: {
			en: "Refund receipt sent to printer.",
			ar: "تم إرسال إيصال المرتجع إلى الطابعة.",
		},
		refundReceiptExportedPdf: {
			en: "Refund receipt exported as PDF.",
			ar: "تم تصدير إيصال المرتجع كـ PDF.",
		},
		selectExpenseReceiptImage: {
			en: "Select Expense Receipt Image",
			ar: "حدد صورة إيصال المصاريف",
		},
		selectInventoryItemImage: {
			en: "Select Inventory Item Image",
			ar: "حدد صورة عنصر المخزون",
		},
		selectRepairPhoto: { en: "Select Repair Photo", ar: "اختار صورة الصيانة" },
		selectReportOutputFolder: {
			en: "Select Report Output Folder",
			ar: "حدد مجلد إخراج التقرير",
		},
		sessionExpiredInactivity: {
			en: "Session expired due to inactivity.",
			ar: "انتهت الجلسة بسبب عدم النشاط.",
		},
		sessionExpiredUserInactive: {
			en: "Session expired because the user is no longer active.",
			ar: "انتهت الجلسة لأن المستخدم مش نشط.",
		},
		service: { en: "Service", ar: "خدمة" },
		sqlite: { en: "SQLite", ar: "SQLite" },
		startupError: { en: "Startup Error", ar: "خطأ في بدء التشغيل" },
		summaryField: { en: "Summary Field", ar: "حقل الملخص" },
		system: { en: "System", ar: "نظام" },
		tableWithName: { en: "Table: {name}", ar: "الجدول: {name}" },
		thankYouForBusiness: {
			en: "Thank you for your business.",
			ar: "شكرا لك على عملك.",
		},
		ticketNumber: { en: "Ticket #", ar: "رقم التذكرة" },
		unableToPrintDocument: {
			en: "Unable to print document.",
			ar: "غير قادر على طباعة المستند.",
		},
		noPrintersAvailable: {
			en: "No printer detected. Connect and install your USB thermal printer, then try again.",
			ar: "لم يتم العثور على طابعة. وصّل وثبّت الطابعة الحرارية USB في إعدادات النظام ثم أعد المحاولة.",
		},
		printerUnavailable: {
			en: "Printer is unavailable. Check power, USB cable, and system printer status, then try again.",
			ar: "الطابعة غير متاحة الآن. تحقق من الكهرباء وكابل USB وحالة الطابعة في النظام ثم أعد المحاولة.",
		},
		unitCost: { en: "Unit Cost", ar: "تكلفة الوحدة" },
		userLoggedOut: {
			en: "User logged out.",
			ar: "قام المستخدم بتسجيل الخروج.",
		},
		value: { en: "Value", ar: "قيمة" },
	},

	// Modeal
	modeal: {
		close: { en: "Close", ar: "إغلاق" },
	},

	// Logout
	logout: {
		button: { en: "Logout", ar: "تسجيل خروج" },
	},

	// Nav
	nav: {
		customers: { en: "Customers", ar: "العملاء" },
		dashboard: { en: "Dashboard", ar: "لوحة التحكم" },
		expenses: { en: "Expenses", ar: "المصروفات" },
		inventory: { en: "Inventory", ar: "المخزون" },
		invoices: { en: "Invoices", ar: "الفواتير" },
		electronicServices: {
			en: "Electronic Services",
			ar: "الخدمات الإلكترونية",
		},
		pos: { en: "Point of Sale", ar: "نظام البيع" },
		purchaseOrders: { en: "Purchase Orders", ar: "طلبات الشراء من الموردين" },
		repairs: { en: "Repair Jobs", ar: "طلبات الصيانة" },
		refunds: { en: "Refunds", ar: "المرتجعات" },
		debts: { en: "Debt Reminder", ar: "متابعة الديون" },
		reports: { en: "Reports", ar: "التقارير" },
		settings: { en: "Settings", ar: "الإعدادات" },
		about: { en: "About", ar: "عن التطبيق" },
	},

	electronicServices: {
		title: { en: "Electronic Services Center", ar: "مركز الخدمات الإلكترونية" },
		pageHint: {
			en: "Run wallet, bill, recharge, and provider-balance operations without mixing them with inventory sales.",
			ar: "نفّذ خدمات المحافظ والفواتير والشحن وأرصدة المزودين بدون خلطها بمبيعات المخزون.",
		},
		newTransaction: { en: "New Service Transaction", ar: "عملية خدمات جديدة" },
		newTransactionHint: {
			en: "Choose provider and service first, then enter the customer number and amount.",
			ar: "اختر المزود والخدمة أولًا، ثم أدخل رقم العميل وقيمة العملية.",
		},
		provider: { en: "Provider", ar: "المزود" },
		providerPlaceholder: { en: "Select Fawry, Aman, or a wallet", ar: "اختر المزود مثل فوري أو أمان أو محفظة" },
		providerSelectHelp: {
			en: "Services are grouped under a provider or wallet balance.",
			ar: "كل خدمة مرتبطة برصيد مزود أو محفظة.",
		},
		serviceProviders: { en: "Service providers", ar: "مزودو الخدمة" },
		serviceProvidersHelp: {
			en: "Select one or more providers. The app will create a service copy for each selected provider.",
			ar: "اختر مزودًا واحدًا أو أكثر. سيُنشئ البرنامج نسخة من الخدمة لكل مزود محدد.",
		},
		belongsToProvider: { en: "Belongs to", ar: "تابعة لمزود" },
		selectAllProviders: { en: "Select all", ar: "تحديد الكل" },
		clearProviders: { en: "Clear selection", ar: "مسح التحديد" },
		service: { en: "Service", ar: "الخدمة" },
		servicePlaceholder: {
			en: "Select recharge, bill payment, or wallet service",
			ar: "اختر شحن رصيد أو دفع فاتورة أو خدمة محفظة",
		},
		customerPhone: { en: "Customer phone", ar: "رقم العميل" },
		customerPhoneHelp: {
			en: "Use the customer phone or account number printed on the service receipt.",
			ar: "استخدم رقم هاتف العميل أو رقم الحساب المطلوب في إيصال الخدمة.",
		},
		customerName: { en: "Customer name", ar: "اسم العميل" },
		amount: { en: "Operation amount", ar: "قيمة العملية" },
		serviceFee: { en: "Service fee", ar: "رسوم الخدمة" },
		serviceFeeHelp: { en: "Service fee is the shop profit only.", ar: "رسوم الخدمة هي ربح المحل فقط." },
		profit: { en: "Profit", ar: "الربح" },
		totalCollected: { en: "Total required", ar: "الإجمالي المطلوب" },
		totalCollectedHelp: {
			en: "Total = operation amount + service fee when cash is collected from the customer.",
			ar: "الإجمالي = قيمة العملية + رسوم الخدمة عند التحصيل من العميل.",
		},
		paymentMethod: { en: "Payment method", ar: "طريقة الدفع" },
		referenceNumber: { en: "Reference", ar: "رقم المرجع" },
		execute: { en: "Execute", ar: "تنفيذ العملية" },
		printReceipt: { en: "Print receipt", ar: "طباعة إيصال" },
		transactions: { en: "Transactions", ar: "العمليات" },
		transactionsHint: {
			en: "Recent service transactions with amount, fee, profit, reference, and status.",
			ar: "آخر عمليات الخدمات مع القيمة والرسوم والربح والمرجع والحالة.",
		},
		providerBalances: { en: "Provider balances", ar: "أرصدة المزودين" },
		providerBalancesHint: {
			en: "Monitor machine and wallet balances and run settlements from here.",
			ar: "تابع أرصدة الماكينات والمحافظ ونفّذ التسويات من هنا.",
		},
		catalog: { en: "Catalog", ar: "الكتالوج" },
		catalogHint: {
			en: "Define service fees and balance/cash effects once, then use them quickly.",
			ar: "عرّف رسوم الخدمات وتأثير الرصيد والكاش مرة واحدة لاستخدامها بسرعة.",
		},
		providers: { en: "Providers", ar: "المزودون" },
		providersHint: {
			en: "Add providers such as Fawry, Aman, Bee, or wallet accounts.",
			ar: "أضف مزودين مثل فوري أو أمان أو Bee أو حسابات المحافظ.",
		},
		addProvider: { en: "Add provider", ar: "إضافة مزود" },
		editProvider: { en: "Edit provider", ar: "تعديل مزود" },
		addService: { en: "Add service", ar: "إضافة خدمة" },
		editService: { en: "Edit service", ar: "تعديل خدمة" },
		providerType: { en: "Provider type", ar: "نوع المزود" },
		providerNameHelp: {
			en: "Example: Fawry, Aman, Vodafone Cash, or We Pay.",
			ar: "مثال: فوري، أمان، Vodafone Cash، أو We Pay.",
		},
		serviceNameHelp: {
			en: "Example: Recharge, internet bill, wallet withdrawal, or top-up card.",
			ar: "مثال: شحن رصيد، فاتورة إنترنت، سحب محفظة، أو كارت شحن.",
		},
		settlement: { en: "Settlement", ar: "تسوية" },
		settlementType: { en: "Settlement type", ar: "نوع التسوية" },
		addBalance: { en: "Add balance", ar: "إضافة رصيد" },
		payDebt: { en: "Pay debt", ar: "دفع مديونية" },
		currentBalance: { en: "Current balance", ar: "الرصيد الحالي" },
		creditLimit: { en: "Credit limit", ar: "الحد الآجل" },
		availableBalance: { en: "Available", ar: "المتاح" },
		balanceStatus: { en: "Status", ar: "حالة الرصيد" },
		good: { en: "Good", ar: "جيد" },
		low: { en: "Low", ar: "منخفض" },
		negative: { en: "Negative", ar: "بالسالب" },
		todayTransactions: { en: "Today transactions", ar: "عمليات اليوم" },
		todayProfit: { en: "Today profit", ar: "أرباح اليوم" },
		netCash: { en: "Net cash", ar: "صافي الكاش" },
		topService: { en: "Top service", ar: "أكثر خدمة" },
		topProvider: { en: "Top provider", ar: "أكثر مزود" },
		lowBalanceAlert: { en: "Low balance alerts", ar: "تنبيهات الرصيد" },
		feeType: { en: "Fee type", ar: "نوع الرسوم" },
		feeTypeHelp: {
			en: "Fixed, percent, tiered, or manual. Manual fees require entering the fee during the transaction.",
			ar: "ثابتة أو نسبة أو شرائح أو يدوية. الرسوم اليدوية تُدخل وقت تنفيذ العملية.",
		},
		feeValue: { en: "Fee value", ar: "قيمة الرسوم" },
		feePreviewTitle: { en: "Fee preview", ar: "معاينة الرسوم" },
		feePreviewHelp: { en: "Current fee setting", ar: "إعداد الرسوم الحالي" },
		tieredFeePreview: { en: "Calculated from the tier table below", ar: "تُحسب من جدول الشرائح بالأسفل" },
		tiersJson: {
			en: 'Tiers JSON, e.g. [{"min":1,"max":100,"fee":3}]',
			ar: 'شرائح JSON مثال [{"min":1,"max":100,"fee":3}]',
		},
		tiersEditorTitle: { en: "Fee tiers", ar: "شرائح الرسوم" },
		tiersEditorHelp: {
			en: "Add rows instead of writing JSON. The app will save the correct formula automatically.",
			ar: "أضف الصفوف بدل كتابة JSON. سيحفظ البرنامج الصيغة الصحيحة تلقائيًا.",
		},
		addTier: { en: "Add tier", ar: "إضافة شريحة" },
		tierFrom: { en: "From amount", ar: "من قيمة" },
		tierTo: { en: "To amount", ar: "إلى قيمة" },
		tierFee: { en: "Fee", ar: "الرسوم" },
		tierOpenEnded: { en: "Open", ar: "مفتوح" },
		tierRowPreview: { en: "Tier", ar: "الشريحة" },
		operationType: { en: "Operation type", ar: "نوع العملية" },
		cashDirection: { en: "Cash direction", ar: "تأثير الكاش" },
		providerBalanceDirection: { en: "Provider balance direction", ar: "تأثير رصيد المزود" },
		affectsProviderBalance: { en: "Affects provider balance", ar: "يؤثر على رصيد المزود" },
		reverse: { en: "Reverse", ar: "عكس" },
		reverseReason: { en: "Reverse reason", ar: "سبب العكس" },
		receipt: { en: "Electronic service receipt", ar: "إيصال خدمة إلكترونية" },
		receiptPrinted: { en: "Electronic service receipt printed.", ar: "تمت طباعة إيصال الخدمة الإلكترونية." },
		employee: { en: "Employee", ar: "الموظف" },
		manualFeeHint: { en: "Manual fee is allowed for this service.", ar: "هذه الخدمة تسمح بإدخال الرسوم يدويًا." },
		cashPreview: { en: "Cash movement", ar: "حركة الخزنة" },
		providerPreview: { en: "Provider balance change", ar: "تغير رصيد المزود" },
		shopProfitPreview: { en: "Shop profit", ar: "ربح المحل" },
		shortcutsHint: {
			en: "Shortcuts: Ctrl/Cmd+E new transaction, F2 recharge, F3 bill, F4 wallet, Ctrl/Cmd+P print.",
			ar: "اختصارات: Ctrl/Cmd+E عملية جديدة، F2 شحن، F3 فاتورة، F4 محفظة، Ctrl/Cmd+P طباعة.",
		},
		allowNegativeBalance: { en: "Allow negative balance", ar: "السماح برصيد سالب" },
		providerActive: { en: "Provider active", ar: "المزود مفعل" },
		serviceActive: { en: "Service active", ar: "الخدمة مفعلة" },
		reverseWarning: {
			en: "Reversing keeps the original transaction and creates an opposite accounting effect.",
			ar: "العكس لا يحذف العملية الأصلية، بل ينشئ أثرًا محاسبيًا عكسيًا.",
		},
		emptyTransactions: {
			en: "No service transactions yet. Start by creating the first transaction.",
			ar: "لا توجد عمليات خدمات بعد. ابدأ بإنشاء أول عملية.",
		},
		emptyProviders: {
			en: "Add a service provider such as Fawry or Vodafone Cash to start.",
			ar: "أضف مزود خدمة مثل فوري أو Vodafone Cash للبدء.",
		},
		emptyServices: {
			en: "Add services such as recharge or bill payment.",
			ar: "أضف خدمات مثل شحن رصيد أو دفع فاتورة.",
		},
		providerTypes: {
			machine: { en: "Machine", ar: "ماكينة" },
			wallet: { en: "Wallet", ar: "محفظة" },
			provider: { en: "Provider", ar: "مزود" },
			other: { en: "Other", ar: "أخرى" },
		},
		paymentMethods: {
			CASH: { en: "Cash", ar: "نقدي" },
			CARD: { en: "Card", ar: "بطاقة" },
			TRANSFER: { en: "Transfer", ar: "تحويل" },
			OTHER: { en: "Other", ar: "أخرى" },
		},
		feeTypes: {
			fixed: { en: "Fixed", ar: "ثابتة" },
			percent: { en: "Percent", ar: "نسبة" },
			tiered: { en: "Tiered", ar: "شرائح" },
			manual: { en: "Manual", ar: "يدوية" },
		},
		balanceDirections: {
			decrease: { en: "Provider balance decreases", ar: "ينقص رصيد المزود" },
			increase: { en: "Provider balance increases", ar: "يزيد رصيد المزود" },
			none: { en: "No provider balance effect", ar: "بدون تأثير على رصيد المزود" },
		},
		cashDirections: {
			increase: { en: "Cash in", ar: "دخول خزنة" },
			decrease: { en: "Cash out", ar: "خروج خزنة" },
			none: { en: "No cash effect", ar: "بدون تأثير على الخزنة" },
		},
		settlementTypes: {
			recharge_balance: { en: "Recharge provider balance", ar: "شحن رصيد مزود" },
			withdraw_balance: { en: "Withdraw provider balance", ar: "سحب من رصيد مزود" },
			credit_increase: { en: "Credit balance from provider", ar: "رصيد آجل من المزود" },
			credit_payment: { en: "Pay provider debt", ar: "دفع مديونية مزود" },
			manual_adjustment: { en: "Manual adjustment", ar: "تعديل يدوي" },
		},
		status: {
			completed: { en: "Completed", ar: "مكتملة" },
			cancelled: { en: "Cancelled", ar: "ملغاة" },
			reversed: { en: "Reversed", ar: "معكوسة" },
			failed: { en: "Failed", ar: "فاشلة" },
			active: { en: "Active", ar: "مفعل" },
			inactive: { en: "Inactive", ar: "غير مفعل" },
		},
		tooltip: {
			providerBalance: {
				en: "The balance available in the machine or wallet before/after service operations.",
				ar: "الرصيد المتاح في ماكينة أو محفظة المزود قبل وبعد عمليات الخدمات.",
			},
			creditLimit: {
				en: "Allowed credit limit before the provider is considered low or in debt.",
				ar: "حد السماح الآجل قبل اعتبار الرصيد منخفضًا أو مديونية.",
			},
			serviceFee: {
				en: "Only the service fee is counted as profit. The operation amount is not product revenue.",
				ar: "رسوم الخدمة فقط تُحسب كربح. قيمة العملية ليست إيراد منتجات.",
			},
			settlement: {
				en: "A settlement changes provider balance, cash, or provider debt outside customer transactions.",
				ar: "التسوية تغيّر رصيد المزود أو الخزنة أو مديونية المزود خارج عمليات العملاء.",
			},
			reverse: {
				en: "Reverse the accounting effect without deleting the transaction.",
				ar: "يعكس الأثر المحاسبي بدون حذف العملية.",
			},
		},
		withdrawalPolicy: { en: "Wallet withdrawal policy", ar: "سياسة سحب المحافظ" },
		withdrawalPolicyNet: { en: "Customer receives net amount", ar: "العميل يستلم صافي المبلغ" },
		withdrawalPolicyFullPlusFee: {
			en: "Customer receives full amount and pays fee separately",
			ar: "العميل يستلم كامل المبلغ ويدفع الخدمة منفصلة",
		},
		transactionCreated: { en: "Transaction completed.", ar: "تم تنفيذ العملية." },
		providerSaved: { en: "Provider saved.", ar: "تم حفظ المزود." },
		serviceSaved: { en: "Service saved.", ar: "تم حفظ الخدمة." },
		settlementSaved: { en: "Settlement saved.", ar: "تم حفظ التسوية." },
		reversed: { en: "Transaction reversed.", ar: "تم عكس العملية." },
		none: { en: "None", ar: "لا يوجد" },
	},

	// About Page
	aboutPage: {
		title: { en: "Uno Lite System", ar: "نظام Uno Lite System" },
		subtitle: {
			en: "Professional Repair & Inventory Management Solution",
			ar: "حل احترافي لإدارة الصيانة والمخزون",
		},
		version: { en: "Version {v}", ar: "الإصدار {v}" },
		missionTitle: { en: "Our Mission", ar: "مهمتنا" },
		missionText: {
			en: "Uno Lite System is designed to empower small to medium-sized repair businesses with cutting-edge tools for tracking repairs, managing inventory, and handling sales seamlessly. We believe in simplicity without sacrificing power.",
			ar: "تم تصميم نظام أونو لايت لتمكين شركات الصيانة الصغيرة والمتوسطة بأدوات متطورة لتتبع الإصلاحات وإدارة المخزون والتعامل مع المبيعات بسلاسة. نحن نؤمن بالبساطة دون التضحية بالقوة.",
		},
		supportTitle: { en: "Support & Community", ar: "الدعم والمجتمع" },
		supportText: {
			en: "We are committed to your success. If you encounter any issues or have suggestions for future features, our team is ready to listen and help.",
			ar: "نحن ملتزمون بنجاحك. إذا واجهت أي مشاكل أو كان لديك اقتراحات لميزات مستقبلية، فإن فريقنا مستعد للاستماع والمساعدة.",
		},
		craftedBy: {
			en: "Crafted by Mustapha Othman",
			ar: "تم التطوير بواسطة مصطفى عثمان",
		},
		devQuote: {
			en: '"Building the future of retail management, one line of code at a time."',
			ar: '"بناء مستقبل إدارة التجزئة، سطر برمجى تلو الآخر."',
		},
		portfolio: { en: "Portfolio", ar: "معرض الأعمال" },
		rights: {
			en: "© 2026 Uno Lite. All rights reserved.",
			ar: "© 2026 أونو لايت. جميع الحقوق محفوظة.",
		},
	},

	// New
	"new": {
		customer: { en: "New Customer", ar: "عميل جديد" },
		repair: { en: "New Repair", ar: "صيانة جديدة" },
	},

	// Page
	page: {
		repairDetail: { en: "Repair Detail", ar: "تفاصيل الصيانة" },
	},

	// Pdf
	pdf: {
		customer: { en: "Customer", ar: "عميل" },
		date: { en: "Date", ar: "التاريخ" },
		item: { en: "Item", ar: "صنف" },
		payment: { en: "Payment", ar: "الدفع" },
		qty: { en: "Qty", ar: "الكمية" },
		saleNumber: { en: "Sale #", ar: "رقم البيع" },
		total: { en: "Total", ar: "المجموع" },
		unitPrice: { en: "Unit Price", ar: "سعر الوحدة" },
	},

	// Pattern Lock
	patternLock: {
		drawUnlockPattern: { en: "Draw Unlock Pattern", ar: "ارسم نمط الفتح" },
		pattern: { en: "Pattern", ar: "نمط" },
	},

	// R
	r: {
		actions: { en: "Actions", ar: "الإجراءات" },
		customer: { en: "Customer", ar: "عميل" },
		days: {
			left: { en: "Days Left", ar: "الأيام المتبقية" },
		},
		delete: { en: "Delete", ar: "حذف" },
		device: { en: "Device", ar: "جهاز" },
		edit: { en: "Edit", ar: "تعديل" },
		est: {
			completion: { en: "Est. Completion", ar: "ميعاد الانتهاء المتوقع" },
		},
		in: {
			repair: { en: "In Repair", ar: "في الإصلاح" },
		},
		print: { en: "Print", ar: "طباعة" },
		priority: { en: "Priority", ar: "أولوية" },
		received: { en: "Received", ar: "تم الاستلام" },
		status: { en: "Status", ar: "الحالة" },
		technician: { en: "Technician", ar: "فني" },
	},

	// Repair
	repair: {
		code: { en: "Repair Code", ar: "كود الصيانة" },
	},

	// Repair Detail
	repairDetail: {
		services: { en: "Repair Services", ar: "خدمات الصيانة" },
		color: { en: "Color", ar: "لون" },
		costBreakdown: { en: "Cost Breakdown", ar: "تقسيم التكلفة" },
		daysLeft: { en: "Days Left", ar: "الأيام المتبقية" },
		diagnosisUpdated: { en: "Diagnosis Updated", ar: "تم تحديث التشخيص" },
		editRepair: { en: "Edit Repair", ar: "تعديل الصيانة" },
		hidePinPassword: { en: "Hide Pin Password", ar: "إخفاء كلمة المرور" },
		inRepair: { en: "In Repair", ar: "في الإصلاح" },
		invoiceGenerated: { en: "Invoice Generated", ar: "تم إنشاء الفاتورة" },
		item: { en: "Item", ar: "صنف" },
		labor: { en: "Labor", ar: "المصنعية" },
		laborCostPlaceholder: {
			en: "Labor Cost Placeholder",
			ar: "تكلفة المصنعية",
		},
		manualPartName: { en: "Manual Part Name", ar: "اسم قطعة يدوي" },
		manualPartNamePlaceholder: {
			en: "Enter part name if not in inventory",
			ar: "اكتب اسم القطعة لو مش موجودة في المخزون",
		},
		markDelivered: { en: "Mark Delivered", ar: "تحديد كـ تم التسليم" },
		markedAsDelivered: {
			en: "Marked As Delivered",
			ar: 'تم وضع علامة "تم التسليم".',
		},
		markedAsReady: { en: "Marked As Ready", ar: 'تم وضع علامة "جاهزة".' },
		markReady: { en: "Mark Ready", ar: "تحديد كـ جاهز" },
		noInvoiceLinkedForRefund: {
			en: "No linked invoice found for this repair.",
			ar: "لا توجد فاتورة مرتبطة بهذه الصيانة.",
		},
		newStatus: { en: "New Status", ar: "الحالة الجديدة" },
		notesUpdated: { en: "Notes Updated", ar: "تم تحديث الملاحظات" },
		openCustomer: { en: "Open Customer", ar: "فتح بيانات العميل" },
		part: { en: "Part", ar: "جزء" },
		partAdded: { en: "Part Added", ar: "تمت إضافة الجزء" },
		partDeleted: { en: "Part Deleted", ar: "تم حذف القطعة" },
		parts: { en: "Parts", ar: "أجزاء" },
		partsUsed: { en: "Parts Used", ar: "الأجزاء المستخدمة" },
		photo: { en: "Photo", ar: "صورة" },
		photoFilePath: { en: "Photo File Path", ar: "مسار ملف الصور" },
		noPhotosUploadedYet: {
			en: "No photos uploaded yet.",
			ar: "لسه مفيش صور مرفوعة.",
		},
		photoSaved: { en: "Photo Saved", ar: "تم حفظ الصورة" },
		deletePhotoConfirm: {
			en: "Delete this photo?",
			ar: "هل تريد حذف هذه الصورة؟",
		},
		photoDeleted: { en: "Photo deleted.", ar: "تم حذف الصورة." },
		pinPassword: { en: "Pin Password", ar: "PIN/الباسورد" },
		printTicket: { en: "Print Ticket", ar: "طباعة تذكرة" },
		qty: { en: "Qty", ar: "الكمية" },
		received: { en: "Received", ar: "تم الاستلام" },
		repairStatusUpdated: {
			en: "Repair Status Updated",
			ar: "تم تحديث حالة الصيانة",
		},
		saveNotes: { en: "Save Notes", ar: "حفظ الملاحظات" },
		deletePartConfirm: {
			en: "Delete this part from repair?",
			ar: "تمسح القطعة دي من الصيانة؟",
		},
		selectInventoryOptional: {
			en: "Select inventory item (optional)",
			ar: "اختار قطعة من المخزون (اختياري)",
		},
		selectInventoryOrEnterManualPart: {
			en: "Select an inventory item, or enter a manual part name.",
			ar: "اختار قطعة من المخزون أو اكتب اسم قطعة يدوي.",
		},
		selectPartToAdd: { en: "Select Part To Add", ar: "اختار قطعة للإضافة" },
		selectPartOrManualPartToAdd: {
			en: "Select part from inventory or enter manual part name.",
			ar: "اختار قطعة من المخزون أو اكتب اسم القطعة اليدوي.",
		},
		selectRepairFromQueue: {
			en: "Select Repair From Queue",
			ar: "اختار صيانة من قائمة الانتظار",
		},
		serial: { en: "Serial", ar: "السيريال" },
		showPinPassword: { en: "Show Pin Password", ar: "إظهار كلمة المرور" },
		ticket: { en: "Ticket", ar: "تذكرة" },
		ticketGenerated: { en: "Ticket Generated", ar: "تم إنشاء التذكرة" },
		timelineAndPhotos: {
			en: "Timeline And Photos",
			ar: "الجدول الزمني والصور",
		},
	},

	// Refunds
	refunds: {
		allSources: { en: "All Sources", ar: "كل المصادر" },
		invoiceNumber: { en: "Invoice #", ar: "رقم الفاتورة" },
		noRefundsFound: { en: "No refunds found.", ar: "لا توجد مرتجعات." },
		printReceipt: { en: "Print Receipt", ar: "طباعة الإيصال" },
		records: { en: "records", ar: "سجل" },
		reference: { en: "Reference", ar: "المرجع" },
		refundNumber: { en: "Refund #", ar: "رقم المرتجع" },
		refundedBy: { en: "Refunded By", ar: "تمت بواسطة" },
		refundReason: { en: "Reason", ar: "السبب" },
		refundReceipt: { en: "Refund Receipt", ar: "إيصال المرتجع" },
		refundReceiptPdfGenerated: {
			en: "Refund receipt PDF generated.",
			ar: "تم إنشاء PDF لإيصال المرتجع.",
		},
		refundReceiptPrinted: {
			en: "Refund receipt sent to printer.",
			ar: "تم إرسال إيصال المرتجع للطابعة.",
		},
		repairRefunds: { en: "Repair Refunds", ar: "مرتجعات الصيانة" },
		saleRefunds: { en: "Sale Refunds", ar: "مرتجعات المبيعات" },
		sourceType: { en: "Source Type", ar: "نوع المصدر" },
		totalRefunds: { en: "Total Refunds", ar: "إجمالي المرتجعات" },
	},

	// Repair Jobs
	repairJobs: {
		deleteRepairTicketConfirm: {
			en: "This will cancel the repair. Paid invoices will be refunded; unpaid invoices will only be voided.",
			ar: "سيتم إلغاء طلب الصيانة. إذا كانت الفاتورة مدفوعة سيتم إنشاء استرجاع، وإذا كانت غير مدفوعة سيتم إلغاؤها فقط.",
		},
		repairDeleted: { en: "Repair cancelled.", ar: "تم إلغاء الصيانة." },
		repairCancelledWithRefund: {
			en: "Repair cancelled and invoice refunded.",
			ar: "تم إلغاء الصيانة واسترجاع الفاتورة.",
		},
		repairCancelledWithVoidInvoice: {
			en: "Repair cancelled and invoice voided.",
			ar: "تم إلغاء الصيانة وإلغاء الفاتورة.",
		},
		repairTicketExported: {
			en: "Repair Ticket Exported",
			ar: "تم تصدير تذكرة الصيانة",
		},
	},

	// Repair Modal
	repairModal: {
		addNewCustomer: { en: "New Customer", ar: "عميل جديد" },
		addressOptional: { en: "Address (optional)", ar: "العنوان (اختياري)" },
		assignTechnician: { en: "Assign technician", ar: "تعيين فني" },
		cancelNewCustomer: { en: "Cancel New Customer", ar: "إلغاء العميل الجديد" },
		createRepair: { en: "Create Repair", ar: "إنشاء صيانة" },
		customerCreatedAndSelected: {
			en: "Customer created and selected.",
			ar: "تم إنشاء العميل واختياره.",
		},
		customerName: { en: "Customer name", ar: "اسم العميل" },
		depositPaidNowOptional: {
			en: "Deposit paid now (optional)",
			ar: "الوديعة المدفوعة الآن (اختياري)",
		},
		deviceBrandRequired: {
			en: "Device brand is required.",
			ar: "العلامة التجارية للجهاز مطلوبة.",
		},
		deviceColor: { en: "Device color", ar: "لون الجهاز" },
		deviceColorRequired: {
			en: "Device color is required.",
			ar: "لون الجهاز مطلوب",
		},
		deviceModel: { en: "Device model", ar: "طراز الجهاز" },
		deviceModelRequired: {
			en: "Device model is required.",
			ar: "طراز الجهاز مطلوب.",
		},
		editRepair: { en: "Edit Repair", ar: "تعديل الصيانة" },
		emailOptional: {
			en: "Email (optional)",
			ar: "البريد الإلكتروني (اختياري)",
		},
		estimatedTotalRepairCost: {
			en: "Estimated total repair cost",
			ar: "التكلفة الإجمالية للإصلاح المقدرة",
		},
		issueDescription: { en: "Issue description", ar: "وصف المشكلة" },
		issueDescriptionRequired: {
			en: "Issue description is required.",
			ar: "وصف المشكلة مطلوب.",
		},
		newRepair: { en: "New Repair", ar: "صيانة جديدة" },
		noCustomerMatches: {
			en: "No customer matches.",
			ar: "مفيش عميل مطابق.",
		},
		pattern: { en: "Pattern", ar: "نمط" },
		patternSavedHint: {
			en: "Pattern will be saved securely as node order (example: 1-2-3-6).",
			ar: "سيتم حفظ النمط بشكل آمن كترتيب عقدة (مثال: 1-2-3-6).",
		},
		pinPassword: { en: "PIN/Password", ar: "PIN/كلمة المرور" },
		repairTicketCreated: {
			en: "Repair ticket created.",
			ar: "تم إنشاء تذكرة الصيانة.",
		},
		repairUpdated: { en: "Repair updated.", ar: "تم تحديث الصيانة." },
		saveAndUseThisCustomer: {
			en: "Save And Use This Customer",
			ar: "حفظ واستخدام هذا العميل",
		},
		searchBrandOrTypeCustom: {
			en: "Search brand or type custom brand",
			ar: "نوع الجهاز (ابل ،سامسونج)",
		},
		searchByNameOrPhone: {
			en: "Search by name or phone",
			ar: "ابحث بالاسم أو رقم الموبايل",
		},
		selectCustomer: { en: "Select customer", ar: "اختار عميل" },
		selectCustomerOrAddNew: {
			en: "Select customer from the list or add a new one.",
			ar: "اختر عميلاً من القائمة أو قم بإضافة عميل جديد.",
		},
		selectedCustomer: { en: "Selected:", ar: "المحدد:" },
		serialNumber: { en: "Serial number", ar: "رقم السيريال" },
		text: { en: "Text", ar: "نص" },
		unlockType: { en: "Unlock Type", ar: "نوع القفل" },
		updateRepair: { en: "Update Repair", ar: "تحديث الصيانة" },
	},

	// Repair Priority
	repairPriority: {
		normal: { en: "Normal", ar: "طبيعي" },
		urgent: { en: "Urgent", ar: "مستعجل" },
	},

	// Repair Status
	repairStatus: {
		cancelled: { en: "Cancelled", ar: "تم الإلغاء" },
		delivered: { en: "Delivered", ar: "تم التوصيل" },
		diagnosing: { en: "Diagnosing", ar: "التشخيص" },
		inRepair: { en: "In Repair", ar: "في الإصلاح" },
		ready: { en: "Ready", ar: "مستعد" },
		received: { en: "Received", ar: "تم الاستلام" },
		waitingParts: { en: "Waiting Parts", ar: "في انتظار قطع الغيار" },
	},

	// Reports
	reports: {
		action: { en: "Action", ar: "إجراء" },
		actions: { en: "Actions", ar: "الإجراءات" },
		actionsThisWeek: { en: "Actions This Week", ar: "الإجراءات هذا الأسبوع" },
		actionsToday: { en: "Actions Today", ar: "الإجراءات اليوم" },
		allActions: { en: "All Actions", ar: "جميع الإجراءات" },
		allModules: { en: "All Modules", ar: "جميع الوحدات" },
		allUsers: { en: "All Users", ar: "كافة المستخدمين" },
		auditLogDetails: { en: "Audit Log Details", ar: "تفاصيل سجل التدقيق" },
		completed: { en: "Completed", ar: "مكتمل" },
		created: { en: "Created", ar: "تم الإنشاء" },
		description: { en: "Description", ar: "وصف" },
		details: { en: "Details", ar: "تفاصيل" },
		diffOldVsNew: { en: "Diff Old Vs New", ar: "الفرق القديم مقابل الجديد" },
		discounts: { en: "Discounts", ar: "خصومات" },
		entity: { en: "Entity", ar: "كيان" },
		loadingActivityMetrics: {
			en: "Loading Activity Metrics",
			ar: "تحميل مقاييس النشاط",
		},
		loginLogout: { en: "Login Logout", ar: "تسجيل دخول / خروج" },
		module: { en: "Module", ar: "الوحدة النمطية" },
		moduleAction: { en: "Module Action", ar: "إجراء الوحدة" },
		month: { en: "Month", ar: "شهر" },
		mostActiveUserToday: {
			en: "Most Active User Today",
			ar: "المستخدم الأكثر نشاطا اليوم",
		},
		"new": { en: "New", ar: "جديد" },
		noActivityForFilters: {
			en: "No Activity For Filters",
			ar: "مفيش نشاط للفلاتر دي",
		},
		noCashierActivityRecords: {
			en: "No Cashier Activity Records",
			ar: "مفيش سجلات نشاط للكاشير",
		},
		noDiffAvailable: { en: "No Diff Available", ar: "مفيش اختلاف متاح" },
		noSummaryData: { en: "No Summary Data", ar: "مفيش بيانات ملخص" },
		notAllowedToExport: {
			en: "Not Allowed To Export",
			ar: "غير مسموح بالتصدير",
		},
		fromDate: { en: "From Date", ar: "من تاريخ" },
		old: { en: "Old", ar: "قديم" },
		refunds: { en: "Refunds", ar: "المبالغ المستردة" },
		repairs: { en: "Repairs", ar: "الإصلاحات" },
		reportExportStarted: {
			en: "Report Export Started",
			ar: "بدأ تصدير التقرير",
		},
		reportExportStartedCsv: {
			en: "CSV export started.",
			ar: "تم بدء تصدير CSV.",
		},
		reportExportStartedPdf: {
			en: "PDF export started.",
			ar: "تم بدء تصدير PDF.",
		},
		revenue: { en: "Revenue", ar: "الإيراد" },
		role: { en: "Role", ar: "الدور" },
		sales: { en: "Sales", ar: "مبيعات" },
		searchEntityOrDetails: {
			en: "Search Entity Or Details",
			ar: "ابحث عن الكيان أو التفاصيل",
		},
		thisMonth: { en: "This Month", ar: "الشهر ده" },
		thisWeek: { en: "This Week", ar: "الأسبوع ده" },
		thisYear: { en: "This Year", ar: "السنة دي" },
		timestamp: { en: "Timestamp", ar: "الطابع الزمني" },
		today: { en: "Today", ar: "النهاردة" },
		toDate: { en: "To Date", ar: "إلى تاريخ" },
		trend: { en: "Trend", ar: "اتجاه" },
		user: { en: "User", ar: "مستخدم" },
		week: { en: "Week", ar: "أسبوع" },
	},

	reportsPage: {
		title: { en: "Reports and Analytics", ar: "التقارير والتحليلات" },
		subtitle: {
			en: "Revenue, profit, expenses, receivables, cash movement and inventory are separated so operational and accounting figures stay clear.",
			ar: "تم فصل الإيرادات والأرباح والمصروفات والمديونيات وحركة الخزنة والمخزون حتى تبقى الأرقام التشغيلية والمحاسبية واضحة.",
		},
		actions: {
			refresh: { en: "Refresh", ar: "تحديث" },
		},
		filters: {
			customRange: { en: "Custom range", ar: "فترة مخصصة" },
		},
		viewModes: {
			simple: { en: "Executive summary", ar: "ملخص تنفيذي" },
			details: { en: "Detailed reports", ar: "تقارير تفصيلية" },
		},
		dataView: {
			tableView: { en: "Table", ar: "جدول" },
			cardView: { en: "Cards", ar: "بطاقات" },
			customizeColumns: { en: "Columns", ar: "الأعمدة" },
			visibleColumns: { en: "Visible columns", ar: "الأعمدة الظاهرة" },
			resetColumns: { en: "Reset", ar: "إعادة ضبط" },
			showDetails: { en: "Details", ar: "التفاصيل" },
			hideDetails: { en: "Hide details", ar: "إخفاء التفاصيل" },
			records: { en: "records", ar: "سجل" },
			showingFirst: {
				en: "Showing the first records for faster review:",
				ar: "يتم عرض أول سجلات لتسريع المراجعة:",
			},
		},
		states: {
			loadingReport: { en: "Loading report...", ar: "جاري تحميل التقرير..." },
			noRecords: {
				en: "No records found for this period.",
				ar: "لا توجد سجلات خلال هذه الفترة.",
			},
			refreshing: { en: "Refreshing report...", ar: "جاري تحديث التقرير..." },
		},
		errors: {
			operationalApiUnavailable: {
				en: "Operational report service is not available.",
				ar: "خدمة التقارير التشغيلية غير متاحة.",
			},
			loadReportsFailed: {
				en: "Could not load reports.",
				ar: "تعذر تحميل التقارير.",
			},
			loadReportFailed: {
				en: "Could not load report.",
				ar: "تعذر تحميل التقرير.",
			},
			unsupportedReport: {
				en: "This report type is not supported.",
				ar: "نوع التقرير هذا غير مدعوم.",
			},
		},
		charts: {
			preview: { en: "Chart preview", ar: "معاينة الرسم البياني" },
		},
		columns: {
			invoice: { en: "Invoice", ar: "الفاتورة" },
			payment: { en: "Payment", ar: "طريقة الدفع" },
			paid: { en: "Paid", ar: "مدفوع" },
			due: { en: "Due", ar: "مستحق" },
			remaining: { en: "Remaining", ar: "المتبقي" },
			profit: { en: "Profit", ar: "الربح" },
			returned: { en: "Returned", ar: "مرتجع" },
			product: { en: "Product", ar: "الصنف" },
			quantity: { en: "Qty", ar: "الكمية" },
			returnValue: { en: "Return value", ar: "قيمة المرتجع" },
			returnedCost: { en: "Returned cost", ar: "تكلفة المرتجع" },
			profitImpact: { en: "Profit impact", ar: "أثر المرتجع على الربح" },
			cashRefund: { en: "Cash refund", ar: "رد نقدي" },
			debtReduction: { en: "Debt reduction", ar: "تخفيض مديونية" },
			movement: { en: "Movement", ar: "نوع الحركة" },
			change: { en: "Change", ar: "التغير" },
			unitCost: { en: "Unit cost", ar: "تكلفة الوحدة" },
			affectedValue: { en: "Affected value", ar: "القيمة المتأثرة" },
			before: { en: "Before", ar: "قبل التسوية" },
			actual: { en: "Actual", ar: "الفعلي" },
			difference: { en: "Difference", ar: "الفرق" },
			financialImpact: { en: "Financial impact", ar: "الأثر المالي" },
			reason: { en: "Reason", ar: "السبب" },
			totalLoss: { en: "Total loss", ar: "إجمالي الخسارة" },
			direction: { en: "Direction", ar: "الاتجاه" },
			source: { en: "Source", ar: "المصدر" },
			method: { en: "Method", ar: "الطريقة" },
			reference: { en: "Reference", ar: "المرجع" },
			repairStatus: { en: "Repair status", ar: "حالة الصيانة" },
			invoiceTotal: { en: "Invoice total", ar: "إجمالي الفاتورة" },
			actualRevenue: { en: "Actual revenue", ar: "الإيراد الفعلي" },
			expectedRevenue: { en: "Expected revenue", ar: "الإيراد المتوقع" },
			partsUsed: { en: "Parts used", ar: "قطع الغيار المستخدمة" },
			partsSales: { en: "Parts sale price", ar: "سعر بيع قطع الغيار" },
			partsProfit: { en: "Parts profit", ar: "ربح قطع الغيار" },
			servicesUsed: { en: "Services used", ar: "الخدمات المستخدمة" },
			serviceRevenue: { en: "Service revenue", ar: "إيراد الخدمات" },
			serviceCost: { en: "Service cost", ar: "تكلفة الخدمات" },
			serviceProfit: { en: "Service profit", ar: "ربح الخدمات" },
			laborProfit: { en: "Labor profit", ar: "ربح المصنعية" },
			invoiceProfit: { en: "Invoice profit", ar: "ربح الفاتورة" },
			actualProfit: { en: "Actual profit", ar: "الربح الفعلي" },
			expectedProfit: { en: "Expected profit", ar: "الربح المتوقع" },
		},
		groups: {
			profit: {
				label: { en: "Sales and profit", ar: "المبيعات والأرباح" },
				description: {
					en: "Revenue, cost, profit, customer revenue and taxes.",
					ar: "الإيرادات والتكلفة والربح وإيرادات العملاء والضرائب.",
				},
			},
			cash: {
				label: { en: "Cash and drawer", ar: "النقدية والخزنة" },
				description: {
					en: "Actual cash movement separated from revenue and profit.",
					ar: "حركة النقد الفعلية منفصلة عن الإيرادات والأرباح.",
				},
			},
			inventory: {
				label: { en: "Inventory reports", ar: "تقارير المخزون" },
				description: {
					en: "Stock value, stock movement and product performance.",
					ar: "قيمة المخزون وحركته وأداء الأصناف.",
				},
			},
			suppliers: {
				label: { en: "Supplier reports", ar: "تقارير الموردين" },
				description: {
					en: "Purchasing, paid amounts and supplier balances.",
					ar: "المشتريات والمدفوعات وأرصدة الموردين.",
				},
			},
			activity: {
				label: { en: "Follow-up and activity", ar: "المتابعة والنشاط" },
				description: {
					en: "System activity, users, modules and related records.",
					ar: "نشاط النظام والمستخدمون والأقسام والسجلات المرتبطة.",
				},
			},
		},
		reports: {
			incomeStatement: {
				description: {
					en: "Shows sales after discounts and returns, then cost of goods sold, gross profit, expenses and net profit.",
					ar: "يعرض المبيعات بعد الخصومات والمرتجعات، ثم تكلفة البضاعة المباعة، ثم مجمل الربح، ثم المصروفات، ثم صافي الربح.",
				},
			},
			repairJobsFinancial: {
				label: {
					en: "Maintenance financial reports",
					ar: "التقارير المالية للصيانة",
				},
				description: {
					en: "Shows repair invoices with actual revenue and profit separated from expected revenue, remaining balance and receivables.",
					ar: "يعرض فواتير الصيانة مع فصل الإيراد والربح الفعليين عن الإيراد المتوقع والمتبقي والمديونيات.",
				},
			},
			customerRevenue: {
				description: {
					en: "Shows customer sales and activity. Debt collection is not counted as new revenue.",
					ar: "يعرض مبيعات العملاء ونشاطهم. تحصيل المديونية لا يُحتسب كإيراد جديد.",
				},
			},
			productPerformance: {
				description: {
					en: "Shows products by sales, profit, margin and stock position.",
					ar: "يعرض أداء الأصناف حسب المبيعات والربح والهامش وحالة المخزون.",
				},
			},
			productPerformanceInventory: {
				description: {
					en: "Shows the most important product sales, profit and margin indicators.",
					ar: "يعرض أهم مؤشرات بيع الأصناف وربحيتها وهوامشها.",
				},
			},
			tax: {
				description: {
					en: "Shows taxable sales and collected tax for the selected period.",
					ar: "يعرض المبيعات الخاضعة للضريبة والضريبة المحصلة خلال الفترة المحددة.",
				},
			},
			salesInvoices: {
				label: { en: "Sales invoice details", ar: "تفاصيل فواتير البيع" },
				description: {
					en: "Shows invoices, payment method, paid amount, remaining balance, returns and expected profit.",
					ar: "يعرض الفواتير وطريقة الدفع والمدفوع والمتبقي والمرتجعات والربح المتوقع.",
				},
			},
			returns: {
				label: { en: "Returns impact", ar: "أثر المرتجعات" },
				description: {
					en: "Shows returned products and their impact on revenue, cost, profit, cash refunds and receivables.",
					ar: "يعرض الأصناف المرتجعة وأثرها على الإيرادات والتكلفة والربح والرد النقدي والمديونيات.",
				},
			},
			cashFlow: {
				description: {
					en: "Shows actual cash entering and leaving. It is not the same as revenue.",
					ar: "يعرض النقد الداخل والخارج فعليًا، وليس مساويًا للإيرادات.",
				},
			},
			cashierShift: {
				description: {
					en: "Shows cashier shift totals, collections, returns and drawer differences.",
					ar: "يعرض إجماليات وردية الكاشير والتحصيلات والمرتجعات وفروق الخزنة.",
				},
			},
			cashierActivity: {
				description: {
					en: "Shows detailed cashier actions and operational activity.",
					ar: "يعرض عمليات الكاشير ونشاطه التشغيلي بالتفصيل.",
				},
			},
			cashierActivityShort: {
				description: {
					en: "Shows cashier operational activity in detail.",
					ar: "يعرض النشاط التشغيلي للكاشير بالتفصيل.",
				},
			},
			cashMovements: {
				label: { en: "Cash movements ledger", ar: "دفتر حركة الخزنة" },
				description: {
					en: "Shows cash sales, debt collections, customer refunds, expenses and other cash movements.",
					ar: "يعرض المبيعات النقدية وتحصيل الديون ورد المبالغ والمصروفات وباقي حركات الخزنة.",
				},
			},
			inventoryValuation: {
				description: {
					en: "Shows current stock value by cost and expected selling value. This is not realized profit.",
					ar: "يعرض قيمة المخزون الحالية بالتكلفة وبسعر البيع المتوقع. هذا ليس ربحًا محققًا.",
				},
			},
			inventoryMovements: {
				label: { en: "Stock movement", ar: "حركة المخزون" },
				description: {
					en: "Shows purchase, sale, return and manual stock movements recorded by the system.",
					ar: "يعرض حركات الشراء والبيع والمرتجعات والتعديلات اليدوية المسجلة في النظام.",
				},
			},
			inventoryAdjustments: {
				label: { en: "Inventory adjustments", ar: "تسويات الجرد" },
				description: {
					en: "Shows stock count increases and shortages without mixing them with sales.",
					ar: "يعرض زيادات وعجز الجرد بدون خلطها مع المبيعات.",
				},
			},
			damagedStock: {
				label: { en: "Damaged stock", ar: "تقرير الهالك" },
				description: {
					en: "Shows damaged or scrapped items and their loss at product cost.",
					ar: "يعرض الأصناف الهالكة أو المستبعدة وقيمة خسارتها حسب تكلفة الصنف.",
				},
			},
			supplierPurchasing: {
				description: {
					en: "Shows purchase orders, products, purchase cost, paid and remaining amounts.",
					ar: "يعرض أوامر الشراء والأصناف وتكلفة الشراء والمدفوع والمتبقي.",
				},
			},
			supplierDebits: {
				description: {
					en: "Shows amounts that still need to be paid to suppliers.",
					ar: "يعرض المبالغ المتبقية المستحقة للموردين.",
				},
			},
			auditLog: {
				description: {
					en: "Shows system actions, users, modules and related records.",
					ar: "يعرض حركات النظام والمستخدمين والأقسام والسجلات المرتبطة.",
				},
			},
		},
		metrics: {
			grossSales: {
				title: { en: "Total sales", ar: "إجمالي المبيعات" },
				help: {
					en: "Sales invoice value before returns.",
					ar: "قيمة فواتير البيع قبل خصم المرتجعات.",
				},
			},
			discounts: {
				help: {
					en: "Discounts applied to sales invoices.",
					ar: "إجمالي الخصومات المطبقة على فواتير البيع.",
				},
			},
			returns: {
				help: {
					en: "Returned product value in this period.",
					ar: "قيمة الأصناف المرتجعة خلال الفترة.",
				},
			},
			netRevenue: {
				help: {
					en: "Sales minus discounts and returns. Expenses are not deducted here.",
					ar: "المبيعات ناقص الخصومات والمرتجعات فقط. المصروفات لا تُخصم هنا.",
				},
			},
			netCogs: {
				title: { en: "Cost of goods sold", ar: "تكلفة البضاعة المباعة" },
				help: {
					en: "Cost of products actually sold after returns.",
					ar: "تكلفة الأصناف المباعة فعليًا بعد المرتجعات.",
				},
			},
			salesOnlyProfit: {
				title: { en: "Sales profit only", ar: "ربح المبيعات فقط" },
				help: {
					en: "Sales revenue minus sales cost, without maintenance revenue or maintenance costs.",
					ar: "إيرادات المبيعات ناقص تكلفة المبيعات فقط، بدون إيرادات أو تكاليف الصيانة.",
				},
			},
			grossProfit: {
				help: {
					en: "Net revenue minus cost of goods sold.",
					ar: "صافي الإيرادات ناقص تكلفة البضاعة المباعة.",
				},
			},
			expenses: {
				help: {
					en: "Expenses reduce final profit, not revenue.",
					ar: "المصروفات تخصم من الربح النهائي وليس من الإيرادات.",
				},
			},
			inventoryLosses: {
				title: { en: "Inventory losses", ar: "خسائر المخزون" },
				help: {
					en: "Damaged stock and inventory shortages reduce net profit without increasing sales.",
					ar: "الهالك وعجز الجرد يقللان صافي الربح دون زيادة المبيعات.",
				},
			},
			finalNetProfit: {
				title: { en: "Final net profit", ar: "صافي الربح النهائي" },
				help: {
					en: "Gross profit minus expenses.",
					ar: "مجمل الربح ناقص المصروفات.",
				},
			},
			finalNetProfitWithLosses: {
				help: {
					en: "Gross profit minus expenses and inventory losses.",
					ar: "مجمل الربح ناقص المصروفات وخسائر المخزون.",
				},
			},
			cashIn: {
				title: { en: "Actual cash in", ar: "النقد الداخل فعليًا" },
				help: {
					en: "Cash collected in the selected period.",
					ar: "النقد المحصل فعليًا خلال الفترة المحددة.",
				},
			},
			cashOut: {
				title: { en: "Actual cash out", ar: "النقد الخارج فعليًا" },
				help: {
					en: "Cash refunds, expenses and supplier payments.",
					ar: "رد مبالغ ومصروفات ومدفوعات موردين.",
				},
			},
			cashFlow: {
				title: { en: "Net cash movement", ar: "صافي حركة الخزنة" },
				help: {
					en: "Actual cash in minus cash out. This is not revenue.",
					ar: "النقد الداخل ناقص الخارج فعليًا. هذا ليس إيرادات.",
				},
			},
			customerReceivables: {
				title: { en: "Customer receivables", ar: "مديونيات العملاء" },
				help: {
					en: "Remaining amounts owed by customers.",
					ar: "المبالغ المتبقية المستحقة على العملاء.",
				},
			},
			supplierDebts: {
				help: {
					en: "Amounts still owed to suppliers.",
					ar: "المبالغ المتبقية المستحقة للموردين.",
				},
			},
			salesRevenue: {
				help: {
					en: "Sales revenue after discounts and returns.",
					ar: "إيرادات المبيعات بعد الخصومات والمرتجعات.",
				},
			},
			serviceRevenue: {
				help: {
					en: "Total repair invoice value in the selected period.",
					ar: "إجمالي فواتير الصيانة خلال الفترة المحددة.",
				},
			},
			totalRevenue: {
				help: {
					en: "Sales revenue plus repair revenue, without adding profit again.",
					ar: "إيرادات المبيعات زائد إيرادات الصيانة دون إضافة الربح مرة أخرى.",
				},
			},
			repairPartsCost: {
				title: { en: "Repair parts cost", ar: "تكلفة قطع غيار الصيانة" },
				help: {
					en: "Inventory cost of parts used in repair jobs.",
					ar: "تكلفة المخزون للقطع المستخدمة في طلبات الصيانة.",
				},
			},
			repairPartsProfit: {
				title: { en: "Repair parts profit", ar: "ربح قطع غيار الصيانة" },
				help: {
					en: "Parts sale price minus parts inventory cost.",
					ar: "سعر بيع القطع ناقص تكلفتها من المخزون.",
				},
			},
			repairLaborProfit: {
				title: { en: "Labor profit", ar: "ربح المصنعية" },
				help: {
					en: "Repair invoice value left after the parts sale price.",
					ar: "قيمة المصنعية داخل فاتورة الصيانة بعد فصل سعر القطع.",
				},
			},
			totalRepairProfit: {
				title: { en: "Total repair profit", ar: "إجمالي ربح الصيانة" },
				help: {
					en: "Repair revenue minus cost of parts used.",
					ar: "إيرادات الصيانة ناقص تكلفة قطع الغيار المستخدمة.",
				},
			},
			stockCostValue: {
				title: { en: "Stock cost value", ar: "قيمة المخزون بالتكلفة" },
				help: {
					en: "Capital currently tied in stock: quantity x unit cost.",
					ar: "رأس المال الموجود في المخزون: الكمية الحالية × تكلفة الوحدة.",
				},
			},
			expectedSaleValue: {
				title: { en: "Expected sale value", ar: "قيمة البيع المتوقعة" },
				help: {
					en: "Expected value if all current stock is sold. It is not current revenue.",
					ar: "قيمة متوقعة عند بيع كامل المخزون الحالي. ليست إيرادًا حاليًا.",
				},
			},
			expectedInventoryProfit: {
				title: { en: "Expected stock profit", ar: "ربح المخزون المتوقع" },
				help: {
					en: "Potential profit from stock, not realized profit.",
					ar: "ربح محتمل من المخزون الحالي وليس ربحًا محققًا.",
				},
			},
		},
		sections: {
			periodResult: {
				title: { en: "Period result", ar: "نتيجة الفترة" },
				description: {
					en: "Actual sales and maintenance result for the selected period. Stock value is not included here.",
					ar: "نتيجة المبيعات والصيانة الفعلية للفترة المحددة. قيمة المخزون لا تدخل هنا.",
				},
			},
			repairAccounting: {
				title: { en: "Maintenance accounting", ar: "محاسبة الصيانة" },
				description: {
					en: "Maintenance revenue is total repair invoices. Maintenance profit is after deducting parts cost.",
					ar: "إيرادات الصيانة هي إجمالي فواتير الصيانة، أما ربح الصيانة فهو بعد خصم تكلفة قطع الغيار المستخدمة.",
				},
			},
			cashDebts: {
				title: { en: "Cash and receivables", ar: "النقدية والمديونيات" },
				description: {
					en: "Cash is actual money movement. Receivables and supplier debts are separate balances.",
					ar: "النقدية هي حركة المال الفعلية. مديونيات العملاء وديون الموردين أرصدة منفصلة.",
				},
			},
			inventoryBalance: {
				title: { en: "Inventory balance", ar: "ملخص المخزون" },
				description: {
					en: "Inventory figures are separate from actual period profit.",
					ar: "أرقام المخزون منفصلة عن الربح الفعلي للفترة.",
				},
			},
		},
		notes: {
			expectedStock: {
				en: "Expected stock figures are not actual profits. They estimate the value of current goods if sold.",
				ar: "أرقام المخزون المتوقعة ليست أرباحًا فعلية، لكنها تقدير لقيمة البضاعة الحالية عند بيعها.",
			},
			cashFlow: {
				en: "Cash flow shows actual cash movement. It is not the same as revenue or profit.",
				ar: "التدفق النقدي يعرض حركة النقد الفعلية، وليس مساويًا للإيرادات أو الربح.",
			},
			repairRevenue: {
				en: "Actual maintenance revenue is only the amount collected. Expected revenue and receivables remain separate until payment, and repair profit is recognized proportionally to the amount paid.",
				ar: "إيراد الصيانة الفعلي هو المبلغ المحصل فقط. يظل الإيراد المتوقع والمديونيات منفصلين حتى السداد، ويُعترف بربح الصيانة بنسبة ما تم تحصيله.",
			},
			electronicServicesProfit: {
				en: "Electronic services profit means service fees only. The operation amount is not counted as real revenue or inventory sales.",
				ar: "أرباح الخدمات الإلكترونية تعني رسوم الخدمة فقط، وليست قيمة العملية بالكامل ولا تُحسب كمبيعات مخزون.",
			},
		},
		formulas: {
			revenue: {
				title: { en: "Net revenue formula", ar: "معادلة صافي الإيرادات" },
				body: {
					en: "Net revenue = sales - discounts - returns",
					ar: "صافي الإيرادات = المبيعات - الخصومات - المرتجعات",
				},
			},
			grossProfit: {
				title: { en: "Gross profit formula", ar: "معادلة مجمل الربح" },
				body: {
					en: "Gross profit = net revenue - cost of goods sold",
					ar: "مجمل الربح = صافي الإيرادات - تكلفة البضاعة المباعة",
				},
			},
			netProfit: {
				title: { en: "Net profit formula", ar: "معادلة صافي الربح" },
				body: {
					en: "Net profit = gross profit - expenses",
					ar: "صافي الربح = مجمل الربح - المصروفات",
				},
			},
		},
		details: {
			chooseGroup: { en: "Choose report group", ar: "اختر مجموعة التقرير" },
			groupReports: { en: "Reports in this group", ar: "تقارير هذه المجموعة" },
		},
		fields: {
			invoice_number: { en: "Invoice number", ar: "رقم الفاتورة" },
			payment_type: { en: "Payment method", ar: "طريقة الدفع" },
			expected_profit: { en: "Expected profit", ar: "الربح المتوقع" },
			returned_amount: { en: "Returned amount", ar: "قيمة المرتجع" },
			sale_number: { en: "Sale number", ar: "رقم فاتورة البيع" },
			return_value: { en: "Return value", ar: "قيمة المرتجع" },
			returned_cost: { en: "Returned cost", ar: "تكلفة المرتجع" },
			profit_impact: { en: "Profit impact", ar: "أثر الربح" },
			cash_refund: { en: "Cash refund", ar: "رد نقدي" },
			debt_reduction: { en: "Debt reduction", ar: "تخفيض مديونية" },
			movement_type: { en: "Movement type", ar: "نوع الحركة" },
			affected_value: { en: "Affected value", ar: "القيمة المتأثرة" },
			quantity_before: { en: "Quantity before", ar: "الكمية قبل التسوية" },
			actual_quantity: { en: "Actual quantity", ar: "الكمية الفعلية" },
			adjustment_type: { en: "Adjustment type", ar: "نوع التسوية" },
			financial_impact: { en: "Financial impact", ar: "الأثر المالي" },
			total_loss: { en: "Total loss", ar: "إجمالي الخسارة" },
			invoice_date: { en: "Invoice date", ar: "تاريخ الفاتورة" },
			total_charged: { en: "Invoice total", ar: "إجمالي الفاتورة" },
			parts_used: { en: "Parts used", ar: "قطع الغيار المستخدمة" },
			parts_sales: { en: "Parts sale price", ar: "سعر بيع قطع الغيار" },
			parts_profit: { en: "Parts profit", ar: "ربح قطع الغيار" },
			labor_charge: { en: "Labor charge", ar: "قيمة المصنعية" },
			payment_method: { en: "Payment method", ar: "طريقة الدفع" },
			amount_paid: { en: "Amount paid", ar: "المبلغ المدفوع" },
			amount_due: { en: "Amount due", ar: "المبلغ المستحق" },
			rows: { en: "Rows", ar: "السجلات" },
			transaction_count: { en: "Transaction count", ar: "عدد العمليات" },
			total_amount: { en: "Total operation value", ar: "إجمالي قيمة العمليات" },
			total_fees: { en: "Total service fees", ar: "إجمالي رسوم الخدمة" },
			net_profit: { en: "Net services profit", ar: "صافي ربح الخدمات" },
			average_profit: { en: "Average profit per transaction", ar: "متوسط ربح العملية" },
			top_provider: { en: "Top provider", ar: "أفضل مزود" },
			top_service: { en: "Top service", ar: "أفضل خدمة" },
			provider_name: { en: "Provider", ar: "المزود" },
			service_name: { en: "Service", ar: "الخدمة" },
			current_balance: { en: "Current balance", ar: "الرصيد الحالي" },
			payable_balance: { en: "Provider debt", ar: "مديونية المزود" },
			by_provider: { en: "By provider", ar: "حسب المزود" },
			by_service: { en: "By service", ar: "حسب الخدمة" },
			by_category: { en: "By service type", ar: "حسب نوع الخدمة" },
			by_employee: { en: "By employee", ar: "حسب الموظف" },
			settlements: { en: "Settlements", ar: "التسويات" },
			cash_impact: { en: "Cash impact", ar: "أثر الخزنة" },
			debt_impact: { en: "Debt impact", ar: "أثر المديونية" },
			cancelled_count: { en: "Cancelled/Reversed operations", ar: "عمليات ملغاة أو معكوسة" },
		},
	},

	// Report Fields
	reportFields: {
		report_type: { en: "Report Type", ar: "نوع التقرير" },
		report_title: { en: "Report Title", ar: "عنوان التقرير" },
		period: { en: "Period", ar: "الفترة" },
		start_date: { en: "Start Date", ar: "تاريخ البداية" },
		end_date: { en: "End Date", ar: "تاريخ النهاية" },
		top_row: { en: "Top Row", ar: "الصف العلوي" },
		middle_row: { en: "Middle Row", ar: "الصف الأوسط" },
		bottom_row: { en: "Bottom Row", ar: "الصف السفلي" },
		summary: { en: "Summary", ar: "الملخص" },
		overview: { en: "Overview", ar: "نظرة عامة" },
		metrics: { en: "Metrics", ar: "المؤشرات" },
		breakdown: { en: "Breakdown", ar: "التفصيل" },
		table_rows: { en: "Table Rows", ar: "صفوف الجدول" },
		totals_row: { en: "Totals Row", ar: "صف الإجماليات" },
		today_revenue: { en: "Today Revenue", ar: "إيراد اليوم" },
		today_profit: { en: "Today Profit", ar: "ربح اليوم" },
		today_profit_margin_percent: {
			en: "Today Profit Margin %",
			ar: "هامش ربح اليوم %",
		},
		today_transactions: { en: "Today Transactions", ar: "معاملات اليوم" },
		average_transaction_value: {
			en: "Average Transaction Value",
			ar: "متوسط قيمة المعاملة",
		},
		active_repairs: { en: "Active Repairs", ar: "الإصلاحات النشطة" },
		ready_repairs_today: {
			en: "Ready Repairs Today",
			ar: "الإصلاحات الجاهزة اليوم",
		},
		revenue_this_month_vs_last_month: {
			en: "Revenue This Month vs Last Month",
			ar: "الإيراد هذا الشهر مقابل الشهر الماضي",
		},
		expenses_this_month_vs_last_month: {
			en: "Expenses This Month vs Last Month",
			ar: "المصروفات هذا الشهر مقابل الشهر الماضي",
		},
		top_selling_products_this_week: {
			en: "Top Selling Products This Week",
			ar: "أفضل المنتجات مبيعًا هذا الأسبوع",
		},
		cash_position_now: { en: "Cash Position Now", ar: "الوضع النقدي الآن" },
		outstanding_repair_value: {
			en: "Outstanding Repair Value",
			ar: "قيمة الإصلاحات المعلقة",
		},
		low_stock_alerts: { en: "Low Stock Alerts", ar: "تنبيهات انخفاض المخزون" },
		recent_transactions: { en: "Recent Transactions", ar: "آخر المعاملات" },
		count: { en: "Count", ar: "العدد" },
		value_at_risk: { en: "Value At Risk", ar: "القيمة المعرضة للخطر" },
		sale_id: { en: "Sale ID", ar: "رقم البيع" },
		sale_number: { en: "Sale Number", ar: "رقم الفاتورة" },
		paid_at: { en: "Paid At", ar: "تاريخ الدفع" },
		customer_name: { en: "Customer Name", ar: "اسم العميل" },
		cashier_name: { en: "Cashier Name", ar: "اسم الكاشير" },
		amount: { en: "Amount", ar: "المبلغ" },
		sales_overview: { en: "Sales Overview", ar: "ملخص المبيعات" },
		transactions_count: { en: "Transactions Count", ar: "عدد المعاملات" },
		gross_sales: { en: "Gross Sales", ar: "إجمالي المبيعات" },
		total_discounts: { en: "Total Discounts", ar: "إجمالي الخصومات" },
		net_sales: { en: "Net Sales", ar: "صافي المبيعات" },
		repair_jobs_opened: {
			en: "Repair Jobs Opened",
			ar: "أعمال الصيانة المفتوحة",
		},
		repair_jobs_completed: {
			en: "Repair Jobs Completed",
			ar: "أعمال الصيانة المكتملة",
		},
		repair_jobs_in_progress: {
			en: "Repair Jobs In Progress",
			ar: "أعمال الصيانة قيد التنفيذ",
		},
		repair_revenue_collected: {
			en: "Repair Revenue Collected",
			ar: "إيراد الصيانة المحصل",
		},
		total_revenue_including_repairs: {
			en: "Total Revenue Including Repairs",
			ar: "إجمالي الإيراد شامل الصيانة",
		},
		total_transactions_including_repairs: {
			en: "Total Transactions Including Repairs",
			ar: "إجمالي المعاملات شامل الصيانة",
		},
		payment_breakdown: { en: "Payment Breakdown", ar: "تفصيل المدفوعات" },
		cash_collected: { en: "Cash Collected", ar: "المبلغ النقدي المحصل" },
		card_collected: { en: "Card Collected", ar: "المبلغ المحصل بالبطاقة" },
		mobile_collected: {
			en: "Mobile Collected",
			ar: "المبلغ المحصل عبر الهاتف",
		},
		split_payments_count: {
			en: "Split Payments Count",
			ar: "عدد المدفوعات المجزأة",
		},
		totals_by_method: { en: "Totals By Method", ar: "الإجماليات حسب الطريقة" },
		category_performance: { en: "Category Performance", ar: "أداء الفئات" },
		top_products: { en: "Top Products", ar: "أفضل المنتجات" },
		hourly_performance: { en: "Hourly Performance", ar: "الأداء بالساعة" },
		sales_by_cashier: { en: "Sales By Cashier", ar: "المبيعات حسب الكاشير" },
		repair_snapshot: { en: "Repair Snapshot", ar: "ملخص الصيانة" },
		kpis: { en: "KPIs", ar: "مؤشرات الأداء" },
		category: { en: "Category", ar: "الفئة" },
		units_sold: { en: "Units Sold", ar: "الوحدات المباعة" },
		gross: { en: "Gross", ar: "الإجمالي" },
		discounts: { en: "Discounts", ar: "الخصومات" },
		net_revenue: { en: "Net Revenue", ar: "صافي الإيراد" },
		cost: { en: "Cost", ar: "التكلفة" },
		cost_price: { en: "Cost Price", ar: "سعر التكلفة" },
		sell_price: { en: "Sell Price", ar: "سعر البيع" },
		retail_price: { en: "Retail Price", ar: "سعر البيع" },
		unit_cost: { en: "Unit Cost", ar: "تكلفة الوحدة" },
		gross_profit: { en: "Gross Profit", ar: "الربح الإجمالي" },
		margin_percent: { en: "Margin %", ar: "نسبة الهامش %" },
		product_name: { en: "Product Name", ar: "اسم المنتج" },
		sku: { en: "SKU", ar: "SKU" },
		quantity: { en: "Quantity", ar: "الكمية" },
		unit_price: { en: "Unit Price", ar: "سعر الوحدة" },
		total: { en: "Total", ar: "الإجمالي" },
		cashier: { en: "Cashier", ar: "الكاشير" },
		transactions: { en: "Transactions", ar: "المعاملات" },
		revenue: { en: "Revenue", ar: "الإيراد" },
		refunds: { en: "Refunds", ar: "المرتجعات" },
		opened: { en: "Opened", ar: "مفتوح" },
		completed: { en: "Completed", ar: "مكتمل" },
		in_progress: { en: "In Progress", ar: "قيد التنفيذ" },
		repair_revenue: { en: "Repair Revenue", ar: "إيراد الصيانة" },
		hour: { en: "Hour", ar: "الساعة" },
		opening_float: { en: "Opening Float", ar: "رصيد البداية" },
		cash_refunds: { en: "Cash Refunds", ar: "المرتجعات النقدية" },
		closing_cash_estimate: {
			en: "Closing Cash Estimate",
			ar: "تقدير النقدية عند الإغلاق",
		},
		actual_cash: { en: "Actual Cash", ar: "النقدية الفعلية" },
		sessions: { en: "Sessions", ar: "الجلسات" },
		day_by_day_revenue: { en: "Day By Day Revenue", ar: "الإيراد يومًا بيوم" },
		day: { en: "Day", ar: "اليوم" },
		this_month: { en: "This Month", ar: "هذا الشهر" },
		last_month: { en: "Last Month", ar: "الشهر الماضي" },
		best_day: { en: "Best Day", ar: "أفضل يوم" },
		worst_day: { en: "Worst Day", ar: "أضعف يوم" },
		month_to_date_summary: {
			en: "Month To Date Summary",
			ar: "ملخص الشهر حتى الآن",
		},
		year_to_date_summary: {
			en: "Year To Date Summary",
			ar: "ملخص السنة حتى الآن",
		},
		changes_vs_previous_period: {
			en: "Changes vs Previous Period",
			ar: "التغيرات مقابل الفترة السابقة",
		},
		current_period: { en: "Current Period", ar: "الفترة الحالية" },
		previous_period: { en: "Previous Period", ar: "الفترة السابقة" },
		revenue_change: { en: "Revenue Change", ar: "تغير الإيراد" },
		transactions_change: { en: "Transactions Change", ar: "تغير المعاملات" },
		average_transaction_value_change: {
			en: "Average Transaction Value Change",
			ar: "تغير متوسط قيمة المعاملة",
		},
		income_statement: { en: "Income Statement", ar: "بيان الدخل" },
		totals_current_period: {
			en: "Totals Current Period",
			ar: "إجماليات الفترة الحالية",
		},
		revenue_costs_expenses_summary: {
			en: "Revenue Costs Expenses Summary",
			ar: "ملخص الإيرادات والتكاليف والمصروفات",
		},
		cash_sales: { en: "Cash Sales", ar: "المبيعات النقدية" },
		repair_inflows: { en: "Repair Inflows", ar: "تدفقات الصيانة الداخلة" },
		refund_outflows: { en: "Refund Outflows", ar: "تدفقات المرتجعات الخارجة" },
		operating_expenses: { en: "Operating Expenses", ar: "المصروفات التشغيلية" },
		purchase_outflows: {
			en: "Purchase Outflows",
			ar: "تدفقات المشتريات الخارجة",
		},
		payment_method_flow: { en: "Payment Method Flow", ar: "تدفق طرق الدفع" },
		net_cash_flow: { en: "Net Cash Flow", ar: "صافي التدفق النقدي" },
		closing_cash_position: {
			en: "Closing Cash Position",
			ar: "الوضع النقدي عند الإغلاق",
		},
		sales_rows: { en: "Sales Rows", ar: "صفوف المبيعات" },
		filters_applied: { en: "Filters Applied", ar: "الفلاتر المطبقة" },
		status: { en: "Status", ar: "الحالة" },
		payment_method: { en: "Payment Method", ar: "طريقة الدفع" },
		customer: { en: "Customer", ar: "العميل" },
		items_count: { en: "Items Count", ar: "عدد العناصر" },
		subtotal: { en: "Subtotal", ar: "الإجمالي الفرعي" },
		discount: { en: "Discount", ar: "الخصم" },
		tax: { en: "Tax", ar: "الضريبة" },
		total_paid: { en: "Total Paid", ar: "الإجمالي المدفوع" },
		top_by_units: { en: "Top By Units", ar: "الأعلى حسب الوحدات" },
		top_by_revenue: { en: "Top By Revenue", ar: "الأعلى حسب الإيراد" },
		top_by_profit: { en: "Top By Profit", ar: "الأعلى حسب الربح" },
		category_totals: { en: "Category Totals", ar: "إجماليات الفئات" },
		insights: { en: "Insights", ar: "الرؤى" },
		inventory_item_id: { en: "Inventory Item ID", ar: "رقم عنصر المخزون" },
		inventory_item_name: { en: "Inventory Item Name", ar: "اسم عنصر المخزون" },
		inventory_item_sku: { en: "Inventory Item SKU", ar: "SKU عنصر المخزون" },
		total_units: { en: "Total Units", ar: "إجمالي الوحدات" },
		total_revenue: { en: "Total Revenue", ar: "إجمالي الإيراد" },
		total_cost: { en: "Total Cost", ar: "إجمالي التكلفة" },
		total_profit: { en: "Total Profit", ar: "إجمالي الربح" },
		avg_margin_percent: { en: "Avg Margin %", ar: "متوسط نسبة الهامش %" },
		repair_id: { en: "Repair ID", ar: "رقم الصيانة" },
		ticket_number: { en: "Ticket Number", ar: "رقم التذكرة" },
		device: { en: "Device", ar: "الجهاز" },
		received_at: { en: "Received At", ar: "تاريخ الاستلام" },
		delivered_at: { en: "Delivered At", ar: "تاريخ التسليم" },
		parts_cost: { en: "Parts Cost", ar: "تكلفة القطع" },
		labor_charge: { en: "Labor Charge", ar: "أجر العمل" },
		total_charged: { en: "Total Charged", ar: "إجمالي المحصل" },
		profit: { en: "Profit", ar: "الربح" },
		completed_jobs: { en: "Completed Jobs", ar: "الأعمال المكتملة" },
		open_jobs: { en: "Open Jobs", ar: "الأعمال المفتوحة" },
		cancelled_jobs: { en: "Cancelled Jobs", ar: "الأعمال الملغاة" },
		total_parts_cost: { en: "Total Parts Cost", ar: "إجمالي تكلفة القطع" },
		total_labor: { en: "Total Labor", ar: "إجمالي أجور العمل" },
		total_revenue_generated: {
			en: "Total Revenue Generated",
			ar: "إجمالي الإيراد المتولد",
		},
		taxable_sales: { en: "Taxable Sales", ar: "المبيعات الخاضعة للضريبة" },
		tax_collected: { en: "Tax Collected", ar: "الضريبة المحصلة" },
		tax_rate: { en: "Tax Rate", ar: "نسبة الضريبة" },
		net_sales_after_tax: {
			en: "Net Sales After Tax",
			ar: "صافي المبيعات بعد الضريبة",
		},
		tax_by_category: { en: "Tax By Category", ar: "الضريبة حسب الفئة" },
		inventory_value: { en: "Inventory Value", ar: "قيمة المخزون" },
		total_quantity: { en: "Total Quantity", ar: "إجمالي الكمية" },
		stock_valuation: { en: "Stock Valuation", ar: "تقييم المخزون" },
		stock_value_cost: {
			en: "Stock Value (Cost)",
			ar: "قيمة المخزون (التكلفة)",
		},
		stock_value_retail: {
			en: "Stock Value (Retail)",
			ar: "قيمة المخزون (سعر البيع)",
		},
		low_stock_items: { en: "Low Stock Items", ar: "عناصر مخزون منخفض" },
		out_of_stock_items: { en: "Out Of Stock Items", ar: "عناصر نافدة المخزون" },
		expense_rows: { en: "Expense Rows", ar: "صفوف المصروفات" },
		revenue_rows: { en: "Revenue Rows", ar: "صفوف الإيرادات" },
		total_expenses: { en: "Total Expenses", ar: "إجمالي المصروفات" },
		sales_revenue: { en: "Sales Revenue", ar: "إيراد المبيعات" },
		net_result: { en: "Net Result", ar: "النتيجة الصافية" },
		purchase_orders: { en: "Purchase Orders", ar: "أوامر الشراء" },
		total_spent_per_supplier: {
			en: "Total Spent Per Supplier",
			ar: "إجمالي الإنفاق لكل مورد",
		},
		top_products_purchased: {
			en: "Top Products Purchased",
			ar: "أكثر المنتجات شراءً",
		},
		supplier_lead_time: { en: "Supplier Lead Time", ar: "مدة توريد المورد" },
		supplier: { en: "Supplier", ar: "المورد" },
		po_number: { en: "PO Number", ar: "رقم أمر الشراء" },
		created_at: { en: "Created At", ar: "تاريخ الإنشاء" },
		monthly_rows: { en: "Monthly Rows", ar: "صفوف شهرية" },
		monthly_revenue_chart: {
			en: "Monthly Revenue Chart",
			ar: "مخطط الإيراد الشهري",
		},
		monthly_profit_chart: {
			en: "Monthly Profit Chart",
			ar: "مخطط الربح الشهري",
		},
		annual_summary: { en: "Annual Summary", ar: "الملخص السنوي" },
		best_month: { en: "Best Month", ar: "أفضل شهر" },
		worst_month: { en: "Worst Month", ar: "أضعف شهر" },
		kpi_summary: { en: "KPI Summary", ar: "ملخص مؤشرات الأداء" },
		growth_vs_previous_year: {
			en: "Growth vs Previous Year",
			ar: "النمو مقابل السنة السابقة",
		},
		average_monthly_revenue: {
			en: "Average Monthly Revenue",
			ar: "متوسط الإيراد الشهري",
		},
		total_transactions: { en: "Total Transactions", ar: "إجمالي المعاملات" },
		total_customers_served: {
			en: "Total Customers Served",
			ar: "إجمالي العملاء المخدومين",
		},
		net_profit: { en: "Net Profit", ar: "صافي الربح" },
		customer_id: { en: "Customer ID", ar: "رقم العميل" },
		total_spent: { en: "Total Spent", ar: "إجمالي الإنفاق" },
		avg_transaction: { en: "Avg Transaction", ar: "متوسط المعاملة" },
		last_visit: { en: "Last Visit", ar: "آخر زيارة" },
		loyalty_points: { en: "Loyalty Points", ar: "نقاط الولاء" },
		customer_lifetime_value: {
			en: "Customer Lifetime Value",
			ar: "قيمة العميل مدى الحياة",
		},
		timestamp: { en: "Timestamp", ar: "الطابع الزمني" },
		user: { en: "User", ar: "المستخدم" },
		user_role: { en: "User Role", ar: "دور المستخدم" },
		module: { en: "Module", ar: "القسم" },
		action: { en: "Action", ar: "الإجراء" },
		description: { en: "Description", ar: "الوصف" },
		entity: { en: "Entity", ar: "الكيان" },
		entity_type: { en: "Entity Type", ar: "نوع الكيان" },
		entity_label: { en: "Entity Label", ar: "اسم الكيان" },
		details: { en: "Details", ar: "التفاصيل" },
		old_value: { en: "Old Value", ar: "القيمة القديمة" },
		new_value: { en: "New Value", ar: "القيمة الجديدة" },
		is_suspicious: { en: "Suspicious", ar: "مشبوه" },
	},

	// Report Values
	reportValues: {
		true: { en: "Yes", ar: "نعم" },
		false: { en: "No", ar: "لا" },
		admin: { en: "Admin", ar: "مدير" },
		cashier: { en: "Cashier", ar: "كاشير" },
		technician: { en: "Technician", ar: "فني" },
		auth: { en: "Auth", ar: "المصادقة" },
		reports: { en: "Reports", ar: "التقارير" },
		inventory: { en: "Inventory", ar: "المخزون" },
		repairs: { en: "Repairs", ar: "الصيانة" },
		pos: { en: "POS", ar: "نظام البيع" },
		settings: { en: "Settings", ar: "الإعدادات" },
		cash: { en: "Cash", ar: "نقدي" },
		card: { en: "Card", ar: "بطاقة" },
		mobile: { en: "Mobile", ar: "تحويل كاش" },
		transfer: { en: "Transfer", ar: "تحويل" },
		other: { en: "Other", ar: "أخرى" },
		split: { en: "Split", ar: "مجزأ" },
		completed: { en: "Completed", ar: "مكتمل" },
		voided: { en: "Voided", ar: "ملغي" },
		paid: { en: "Paid", ar: "مدفوع" },
		partial: { en: "Partial", ar: "جزئي" },
		draft: { en: "Draft", ar: "مسودة" },
		sent: { en: "Sent", ar: "مرسل" },
		void: { en: "Void", ar: "ملغي" },
		open: { en: "Open", ar: "مفتوح" },
		closed: { en: "Closed", ar: "مغلق" },
		derived: { en: "Derived", ar: "مشتق" },
		delivered: { en: "Delivered", ar: "تم التسليم" },
		cancelled: { en: "Cancelled", ar: "ملغي" },
		reversed: { en: "Reversed", ar: "معكوس" },
		recharge_balance: { en: "Recharge provider balance", ar: "شحن رصيد مزود" },
		withdraw_balance: { en: "Withdraw provider balance", ar: "سحب من رصيد مزود" },
		credit_increase: { en: "Credit balance from provider", ar: "رصيد آجل من المزود" },
		credit_payment: { en: "Pay provider debt", ar: "دفع مديونية مزود" },
		manual_adjustment: { en: "Manual adjustment", ar: "تعديل يدوي" },
		received: { en: "Received", ar: "تم الاستلام" },
		ready: { en: "Ready", ar: "جاهز" },
		in_repair: { en: "In Repair", ar: "قيد الصيانة" },
		waiting_parts: { en: "Waiting Parts", ar: "بانتظار قطع الغيار" },
		diagnosing: { en: "Diagnosing", ar: "قيد التشخيص" },
		walk_in: { en: "Walk-in", ar: "عميل عابر" },
		unknown: { en: "Unknown", ar: "غير معروف" },
		system: { en: "System", ar: "النظام" },
		added: { en: "Added", ar: "تمت الإضافة" },
		removed: { en: "Removed", ar: "تمت الإزالة" },
		changed: { en: "Changed", ar: "تم التغيير" },
		same: { en: "Same", ar: "بدون تغيير" },
		user_login: { en: "User Login", ar: "تسجيل دخول مستخدم" },
		user_logout: { en: "User Logout", ar: "تسجيل خروج مستخدم" },
		session_expired: { en: "Session Expired", ar: "انتهت الجلسة" },
		job_ticket_printed: {
			en: "Job Ticket Printed",
			ar: "تمت طباعة تذكرة العمل",
		},
		barcode_printed: { en: "Barcode Printed", ar: "تمت طباعة الباركود" },
		receipt_printed: { en: "Receipt Printed", ar: "تمت طباعة الإيصال" },
		receipt_saved_pdf: { en: "Receipt Saved PDF", ar: "تم حفظ الإيصال PDF" },
		report_viewed: { en: "Report Viewed", ar: "تم عرض التقرير" },
		report_exported: { en: "Report Exported", ar: "تم تصدير التقرير" },
		settings_changed: { en: "Settings Changed", ar: "تم تغيير الإعدادات" },
		tax_rate_changed: { en: "Tax Rate Changed", ar: "تم تغيير نسبة الضريبة" },
	},

	// Report Tokens
	reportTokens: {
		report: { en: "Report", ar: "تقرير" },
		type: { en: "Type", ar: "نوع" },
		title: { en: "Title", ar: "عنوان" },
		period: { en: "Period", ar: "فترة" },
		start: { en: "Start", ar: "بداية" },
		end: { en: "End", ar: "نهاية" },
		date: { en: "Date", ar: "تاريخ" },
		time: { en: "Time", ar: "وقت" },
		timestamp: { en: "Timestamp", ar: "طابع زمني" },
		top: { en: "Top", ar: "علوي" },
		middle: { en: "Middle", ar: "أوسط" },
		bottom: { en: "Bottom", ar: "سفلي" },
		summary: { en: "Summary", ar: "ملخص" },
		overview: { en: "Overview", ar: "نظرة عامة" },
		metrics: { en: "Metrics", ar: "مؤشرات" },
		breakdown: { en: "Breakdown", ar: "تفصيل" },
		table: { en: "Table", ar: "جدول" },
		row: { en: "Row", ar: "صف" },
		rows: { en: "Rows", ar: "صفوف" },
		total: { en: "Total", ar: "إجمالي" },
		totals: { en: "Totals", ar: "إجماليات" },
		today: { en: "Today", ar: "اليوم" },
		yesterday: { en: "Yesterday", ar: "أمس" },
		this: { en: "This", ar: "هذا" },
		last: { en: "Last", ar: "الماضي" },
		month: { en: "Month", ar: "شهر" },
		week: { en: "Week", ar: "أسبوع" },
		year: { en: "Year", ar: "سنة" },
		annual: { en: "Annual", ar: "سنوي" },
		daily: { en: "Daily", ar: "يومي" },
		weekly: { en: "Weekly", ar: "أسبوعي" },
		monthly: { en: "Monthly", ar: "شهري" },
		revenue: { en: "Revenue", ar: "إيراد" },
		profit: { en: "Profit", ar: "ربح" },
		margin: { en: "Margin", ar: "هامش" },
		cost: { en: "Cost", ar: "تكلفة" },
		price: { en: "Price", ar: "سعر" },
		retail: { en: "Retail", ar: "بيع" },
		sell: { en: "Sell", ar: "بيع" },
		percent: { en: "Percent", ar: "نسبة" },
		transactions: { en: "Transactions", ar: "معاملات" },
		transaction: { en: "Transaction", ar: "معاملة" },
		average: { en: "Average", ar: "متوسط" },
		value: { en: "Value", ar: "قيمة" },
		active: { en: "Active", ar: "نشط" },
		ready: { en: "Ready", ar: "جاهز" },
		repair: { en: "Repair", ar: "صيانة" },
		repairs: { en: "Repairs", ar: "صيانة" },
		jobs: { en: "Jobs", ar: "أعمال" },
		job: { en: "Job", ar: "عمل" },
		cash: { en: "Cash", ar: "نقدي" },
		card: { en: "Card", ar: "بطاقة" },
		mobile: { en: "Mobile", ar: "تحويل كاش" },
		payment: { en: "Payment", ar: "دفع" },
		payments: { en: "Payments", ar: "مدفوعات" },
		method: { en: "Method", ar: "طريقة" },
		methods: { en: "Methods", ar: "طرق" },
		split: { en: "Split", ar: "مجزأ" },
		discount: { en: "Discount", ar: "خصم" },
		discounts: { en: "Discounts", ar: "خصومات" },
		refund: { en: "Refund", ar: "مرتجع" },
		refunds: { en: "Refunds", ar: "مرتجعات" },
		tax: { en: "Tax", ar: "ضريبة" },
		expense: { en: "Expense", ar: "مصروف" },
		expenses: { en: "Expenses", ar: "مصروفات" },
		inventory: { en: "Inventory", ar: "مخزون" },
		valuation: { en: "Valuation", ar: "تقييم" },
		supplier: { en: "Supplier", ar: "مورد" },
		suppliers: { en: "Suppliers", ar: "موردين" },
		purchasing: { en: "Purchasing", ar: "مشتريات" },
		purchase: { en: "Purchase", ar: "شراء" },
		orders: { en: "Orders", ar: "أوامر" },
		order: { en: "Order", ar: "أمر" },
		customer: { en: "Customer", ar: "عميل" },
		customers: { en: "Customers", ar: "عملاء" },
		cashier: { en: "Cashier", ar: "كاشير" },
		shift: { en: "Shift", ar: "وردية" },
		user: { en: "User", ar: "مستخدم" },
		users: { en: "Users", ar: "مستخدمين" },
		role: { en: "Role", ar: "دور" },
		status: { en: "Status", ar: "حالة" },
		module: { en: "Module", ar: "قسم" },
		action: { en: "Action", ar: "إجراء" },
		entity: { en: "Entity", ar: "كيان" },
		details: { en: "Details", ar: "تفاصيل" },
		description: { en: "Description", ar: "وصف" },
		old: { en: "Old", ar: "قديم" },
		new: { en: "New", ar: "جديد" },
		diff: { en: "Diff", ar: "فرق" },
		opened: { en: "Opened", ar: "مفتوح" },
		closed: { en: "Closed", ar: "مغلق" },
		open: { en: "Open", ar: "فتح" },
		close: { en: "Close", ar: "إغلاق" },
		completed: { en: "Completed", ar: "مكتمل" },
		cancelled: { en: "Cancelled", ar: "ملغي" },
		voided: { en: "Voided", ar: "ملغي" },
		paid: { en: "Paid", ar: "مدفوع" },
		partial: { en: "Partial", ar: "جزئي" },
		draft: { en: "Draft", ar: "مسودة" },
		sent: { en: "Sent", ar: "مرسل" },
		delivered: { en: "Delivered", ar: "تم التسليم" },
		received: { en: "Received", ar: "تم الاستلام" },
		in: { en: "In", ar: "في" },
		progress: { en: "Progress", ar: "التنفيذ" },
		inflow: { en: "Inflow", ar: "تدفق داخلي" },
		outflow: { en: "Outflow", ar: "تدفق خارجي" },
		gross: { en: "Gross", ar: "إجمالي" },
		net: { en: "Net", ar: "صافي" },
		opening: { en: "Opening", ar: "افتتاحي" },
		closing: { en: "Closing", ar: "ختامي" },
		float: { en: "Float", ar: "رصيد" },
		actual: { en: "Actual", ar: "فعلي" },
		expected: { en: "Expected", ar: "متوقع" },
		balance: { en: "Balance", ar: "رصيد" },
		served: { en: "Served", ar: "مخدوم" },
		lifetime: { en: "Lifetime", ar: "مدى الحياة" },
		loyalty: { en: "Loyalty", ar: "ولاء" },
		points: { en: "Points", ar: "نقاط" },
		first: { en: "First", ar: "أول" },
		visit: { en: "Visit", ar: "زيارة" },
		best: { en: "Best", ar: "أفضل" },
		worst: { en: "Worst", ar: "أضعف" },
		comparison: { en: "Comparison", ar: "مقارنة" },
		change: { en: "Change", ar: "تغير" },
		field: { en: "Field", ar: "حقل" },
		id: { en: "ID", ar: "رقم" },
		name: { en: "Name", ar: "اسم" },
		number: { en: "Number", ar: "رقم" },
		label: { en: "Label", ar: "تسمية" },
		sku: { en: "SKU", ar: "SKU" },
		category: { en: "Category", ar: "فئة" },
		categories: { en: "Categories", ar: "فئات" },
		product: { en: "Product", ar: "منتج" },
		products: { en: "Products", ar: "منتجات" },
		sales: { en: "Sales", ar: "مبيعات" },
		sale: { en: "Sale", ar: "بيع" },
		units: { en: "Units", ar: "وحدات" },
		quantity: { en: "Quantity", ar: "كمية" },
		hour: { en: "Hour", ar: "ساعة" },
		by: { en: "By", ar: "حسب" },
		at: { en: "At", ar: "في" },
		from: { en: "From", ar: "من" },
		to: { en: "To", ar: "إلى" },
		generated: { en: "Generated", ar: "تم الإنشاء" },
		dashboard: { en: "Dashboard", ar: "لوحة" },
		alerts: { en: "Alerts", ar: "تنبيهات" },
		low: { en: "Low", ar: "منخفض" },
		stock: { en: "Stock", ar: "مخزون" },
		risk: { en: "Risk", ar: "مخاطر" },
		outstanding: { en: "Outstanding", ar: "معلق" },
		session: { en: "Session", ar: "جلسة" },
		sessions: { en: "Sessions", ar: "جلسات" },
		login: { en: "Login", ar: "دخول" },
		logout: { en: "Logout", ar: "خروج" },
		suspicious: { en: "Suspicious", ar: "مشبوه" },
		created: { en: "Created", ar: "تم الإنشاء" },
		updated: { en: "Updated", ar: "تم التحديث" },
		deleted: { en: "Deleted", ar: "تم الحذف" },
		linked: { en: "Linked", ar: "مرتبط" },
		soft: { en: "Soft", ar: "مرن" },
		application: { en: "Application", ar: "التطبيق" },
		configuration: { en: "Configuration", ar: "الإعدادات" },
		account: { en: "Account", ar: "حساب" },
		locked: { en: "Locked", ar: "مقفل" },
		until: { en: "Until", ar: "حتى" },
		minutes: { en: "Minutes", ar: "دقائق" },
		successfully: { en: "Successfully", ar: "بنجاح" },
		processed: { en: "Processed", ar: "تمت المعالجة" },
		manual: { en: "Manual", ar: "يدوي" },
		assigned: { en: "Assigned", ar: "تم الإسناد" },
		marked: { en: "Marked", ar: "تم تعيين" },
		started: { en: "Started", ar: "تم البدء" },
		redeemed: { en: "Redeemed", ar: "تم استبدال" },
		earned: { en: "Earned", ar: "تم كسب" },
		parked: { en: "Parked", ar: "معلّق" },
		resumed: { en: "Resumed", ar: "تم الاستئناف" },
		viewed: { en: "Viewed", ar: "تم العرض" },
		exported: { en: "Exported", ar: "تم التصدير" },
		printed: { en: "Printed", ar: "تمت الطباعة" },
		pdf: { en: "PDF", ar: "PDF" },
		barcode: { en: "Barcode", ar: "باركود" },
		receipt: { en: "Receipt", ar: "إيصال" },
		settings: { en: "Settings", ar: "إعدادات" },
		auth: { en: "Auth", ar: "مصادقة" },
		pos: { en: "POS", ar: "نظام بيع" },
		reports: { en: "Reports", ar: "تقارير" },
		invoice: { en: "Invoice", ar: "فاتورة" },
		invoices: { en: "Invoices", ar: "فواتير" },
		walk: { en: "Walk", ar: "عابر" },
		unknown: { en: "Unknown", ar: "غير معروف" },
		other: { en: "Other", ar: "أخرى" },
		transfer: { en: "Transfer", ar: "تحويل" },
		system: { en: "System", ar: "نظام" },
		technician: { en: "Technician", ar: "فني" },
		admin: { en: "Admin", ar: "مدير" },
	},

	// Reports Tabs
	reportsTabs: {
		activityLog: { en: "Activity Log", ar: "سجل النشاط" },
		cashFlow: { en: "Cash Flow", ar: "التدفق النقدي" },
		cashierActivity: { en: "Cashier Activity", ar: "نشاط الكاشير  " },
		cashierShift: { en: "Cashier Shift", ar: "تحول الكاشير" },
		customerRevenue: { en: "Customer Revenue", ar: "إيرادات العملاء" },
		dailySummary: { en: "Daily Summary", ar: "ملخص يومي" },
		electronicServices: { en: "Electronic Services", ar: "الخدمات الإلكترونية" },
		expenses: { en: "Expenses", ar: "المصروفات" },
		incomeStatement: { en: "Income Statement", ar: "بيان الدخل" },
		inventoryValuation: {
			en: "Inventory Valuation",
			ar: "تقييم المخزون",
		},
		monthlyPl: { en: "Monthly Pl", ar: "الربح والخسارة الشهري" },
		productPerformance: {
			en: "Product Performance",
			ar: "أداء المنتج",
		},
		repairsFinancial: { en: "Repairs Financial", ar: "الإصلاحات المالية" },
		salesLedger: { en: "Sales Ledger", ar: "دفتر المبيعات" },
		supplierPurchasing: {
			en: "Supplier Purchasing",
			ar: "شراء الموردين",
		},
		supplierDebits: {
			en: "Supplier Debits",
			ar: "ديون الموردين",
		},
		tax: { en: "Tax", ar: "ضريبة" },
		weekly: { en: "Weekly", ar: "أسبوعي" },
		yearlySummary: { en: "Yearly Summary", ar: "ملخص سنوي" },
	},

	// Report Titles
	reportTitles: {
		cashFlowReport: { en: "Cash Flow Report", ar: "تقرير التدفق النقدي" },
		cashierShiftReport: {
			en: "Cashier / Shift Report",
			ar: "تقرير الكاشير / الوردية",
		},
		customerRevenueReport: {
			en: "Customer Revenue Report",
			ar: "تقرير إيرادات العملاء",
		},
		dailySalesSummary: {
			en: "Daily Sales Summary",
			ar: "ملخص المبيعات اليومية",
		},
		expenseReport: { en: "Expense Report", ar: "تقرير النفقات" },
		electronicServicesReport: {
			en: "Electronic Services Profit Report",
			ar: "تقرير أرباح الخدمات الإلكترونية",
		},
		financialDashboard: {
			en: "Financial Dashboard",
			ar: "لوحة المعلومات المالية",
		},
		incomeStatement: { en: "Income Statement", ar: "بيان الدخل" },
		inventoryValuationReport: {
			en: "Inventory Valuation Report",
			ar: "تقرير تقييم المخزون",
		},
		monthlyProfitAndLossStatement: {
			en: "Monthly Profit & Loss Statement",
			ar: "بيان الربح والخسارة الشهري",
		},
		productPerformanceReport: {
			en: "Product Performance Report",
			ar: "تقرير أداء المنتج",
		},
		repairJobsFinancialReport: {
			en: "Repair Jobs Financial Report",
			ar: "التقرير المالي لوظائف الإصلاح",
		},
		salesDetailReport: {
			en: "Sales Detail Report",
			ar: "تقرير تفاصيل المبيعات",
		},
		supplierAndPurchasingReport: {
			en: "Supplier & Purchasing Report",
			ar: "تقرير الموردين والمشتريات",
		},
		supplierDebitsReport: {
			en: "Supplier Debits Report",
			ar: "تقرير ديون الموردين",
		},
		taxReport: { en: "Tax Report", ar: "تقرير الضرائب" },
		weeklyFinancialReport: {
			en: "Weekly Financial Report",
			ar: "التقرير المالي الأسبوعي",
		},
		yearToDateAndAnnualSummary: {
			en: "Year-to-Date & Annual Summary",
			ar: "من أول السنة لحد دلوقتي + الملخص السنوي",
		},
	},

	// Sales
	sales: {
		addAtLeastOneItemToCart: {
			en: "Add at least one item to cart.",
			ar: "أضف عنصرًا واحدًا على الأقل إلى سلة التسوق.",
		},
		addAtLeastOneItemToHold: {
			en: "Add at least one item to hold.",
			ar: "أضف عنصرًا واحدًا على الأقل للاحتفاظ به.",
		},
		all: { en: "All", ar: "الكل" },
		amountTendered: { en: "Amount Tendered", ar: "المبلغ المدفوع" },
		barcodeScanned: { en: "Barcode scanned.", ar: "تم مسح الباركود." },
		cameraScanFailed: {
			en: "Camera scan failed. Hold barcode steady and try again.",
			ar: "فشل فحص الكاميرا. ثبت الرمز الشريطي وحاول مرة أخرى.",
		},
		cartEmpty: { en: "Cart is empty.", ar: "السله فارغه!" },
		change: { en: "Change", ar: "الباقي" },
		clearCurrentCartConfirm: {
			en: "Clear current cart?",
			ar: "مسح العربة الحالية؟",
		},
		closeScanner: { en: "Close Scanner", ar: "إغلاق الماسح الضوئي" },
		completed: { en: "completed.", ar: "مكتمل." },
		confirmSale: { en: "Confirm Sale", ar: "تأكيد البيع" },
		currentSale: { en: "Current Sale", ar: "نظام البيع" },
		customAmount: { en: "Custom amount", ar: "مبلغ آخر" },
		decreaseQuantity: { en: "Decrease quantity", ar: "تقليل الكمية" },
		debitDue: { en: "Due", ar: "المتبقي" },
		debitDueDate: { en: "Due date", ar: "تاريخ الاستحقاق" },
		debitPaidNow: { en: "Paid now", ar: "المدفوع الآن" },
		debitPaidNowPlaceholder: {
			en: "Amount paid now",
			ar: "المبلغ المدفوع الآن",
		},
		debitSalePayNowPayLater: {
			en: "Debit sale (pay now, pay later)",
			ar: "بيع آجل (دفع الآن والباقي لاحقًا)",
		},
		discount: { en: "Discount", ar: "خصم" },
		finalize: { en: "Finalize", ar: "إنهاء" },
		finalizeSale: { en: "Finalize Sale", ar: "إنهاء البيع" },
		fixedDiscount: { en: "Fixed", ar: "ثابت" },
		half: { en: "Half", ar: "النصف" },
		heldSaleRemoved: {
			en: "Held sale removed.",
			ar: "تمت إزالة البيع المعلق.",
		},
		heldSaleResumed: {
			en: "Held sale resumed:",
			ar: "تم استئناف البيع المعلق:",
		},
		heldSales: { en: "Held Sales", ar: "المبيعات المعلقة" },
		hold: { en: "Hold", ar: "تعليق" },
		isOutOfStock: { en: "is out of stock", ar: "خلص من المخزون" },
		outOfStockNeedRefill: {
			en: "Out of stock. Refill needed.",
			ar: "نفد المخزون. يلزم إعادة التعبئة.",
		},
		increaseQuantity: { en: "Increase quantity", ar: "زيادة الكمية" },
		items: { en: "items", ar: "أغراض" },
		loadingHeldSales: {
			en: "Loading held sales...",
			ar: "جارٍ تحميل المبيعات المعلقة...",
		},
		loyaltyBalance: { en: "Loyalty balance", ar: "رصيد الولاء" },
		newSale: { en: "New Sale", ar: "عمليه بيع جديده" },
		noHeldSales: { en: "No held sales.", ar: "مفيش مبيعات معلقة." },
		noProductFoundForCode: {
			en: "No product found for code",
			ar: "مفيش منتج للكود ده",
		},
		noCustomerMatches: {
			en: "No customer matches.",
			ar: "مفيش عميل مطابق.",
		},
		noSaleFoundForReceipt: {
			en: "No sale found for receipt.",
			ar: "مفيش بيعة للإيصال ده.",
		},
		openBarcodeScanner: {
			en: "Open Barcode Scanner",
			ar: "افتح ماسح الباركود",
		},
		payment: { en: "Payment", ar: "الدفع" },
		paymentCard: { en: "Card", ar: "بطاقة" },
		paymentCash: { en: "Cash", ar: "نقدي" },
		paymentMobile: { en: "Mobile", ar: "تحويل كاش" },
		paymentTransfer: { en: "Transfer", ar: "تحويل" },
		percentDiscount: { en: "Percent", ar: "نسبة مئوية" },
		placeBarcodeInFrame: {
			en: "Place barcode inside the frame",
			ar: "ضع الباركود داخل الإطار",
		},
		pointsShort: { en: "pts", ar: "نقطة" },
		printReceipt: { en: "Print Receipt", ar: "طباعة الإيصال" },
		oneThird: { en: "One third", ar: "دفع الثلث" },
		quarter: { en: "Quarter", ar: "الربع" },
		receiptSentToPrinter: {
			en: "Receipt sent to printer.",
			ar: "تم إرسال الإيصال إلى الطابعة.",
		},
		redeemPoints: { en: "Redeem points", ar: "استبدال النقاط" },
		ref: { en: "Ref", ar: "المرجع" },
		resume: { en: "Resume", ar: "استئناف" },
		resumed: { en: "Resumed", ar: "تم الاستئناف" },
		reviewOrderBeforeFinalizing: {
			en: "Review this order before finalizing.",
			ar: "قم بمراجعة هذا الطلب قبل الانتهاء منه.",
		},
		sale: { en: "Sale", ar: "بيع" },
		saleCompleted: { en: "Sale Completed", ar: "تم البيع" },
		saleFinalized: { en: "Sale finalized.", ar: "تم إنهاء البيع." },
		saleHeld: { en: "Sale held.", ar: "تم تعليق البيع." },
		scanBarcodeThenPressEnter: {
			en: "Scan barcode then press Enter",
			ar: "قم بمسح الباركود ضوئيًا ثم اضغط على Enter",
		},
		gridView: { en: "Grid", ar: "شبكة" },
		itemsPerPage32: { en: "32 per page", ar: "32 في الصفحة" },
		itemsPerPage100: { en: "100 per page", ar: "100 في الصفحة" },
		keyboardShortcuts: { en: "Keyboard shortcuts", ar: "اختصارات لوحة المفاتيح" },
		listView: { en: "List", ar: "قائمة" },
		productsLoadFailed: { en: "Products could not be loaded", ar: "تعذر تحميل المنتجات" },
		productsLoadFailedHint: {
			en: "Check the local connection and try again.",
			ar: "تحقق من الاتصال المحلي ثم حاول مرة أخرى.",
		},
		retryProducts: { en: "Try again", ar: "إعادة المحاولة" },
		showAllProducts: { en: "Show all items", ar: "عرض كل الأصناف" },
		showPagedProducts: { en: "Show pages", ar: "عرض بالصفحات" },
		searchByNameSkuBarcode: {
			en: "Search by name, SKU, or barcode",
			ar: "ابحث بالاسم أو SKU أو الباركود",
		},
		searchCustomerByNameOrPhone: {
			en: "Search customer by name or phone",
			ar: "ابحث عن العميل بالاسم أو رقم الموبايل",
		},
		selectPaymentMethod: {
			en: "Select payment method.",
			ar: "اختار طريقة الدفع.",
		},
		shortcutsHelp: {
			en: "Shortcuts: F1 Search, F2 Scanner, F4 Hold, F5 Resume, F10 Payment, ESC Close",
			ar: "الاختصارات: بحث F1، الماسح الضوئي F2، تعليق F4، استئناف F5، الدفع F10، إغلاق ESC",
		},
		split: { en: "Split", ar: "تقسيم" },
		splitPayments: { en: "Split payments", ar: "تقسيم المدفوعات" },
		splitTotal: { en: "Split Total", ar: "إجمالي التقسيم" },
		splitRemaining: { en: "Remaining", ar: "المتبقي" },
		splitOverpayment: { en: "Overpayment", ar: "الزيادة" },
		stock: { en: "Stock", ar: "مخزون" },
		subtotal: { en: "Subtotal", ar: "المجموع الفرعي" },
		tax: { en: "Tax", ar: "ضريبة" },
		taxRatePlaceholder: { en: "Tax rate %", ar: "معدل الضريبة %" },
		total: { en: "Total", ar: "المجموع" },
		twoThirds: { en: "Two thirds", ar: "دفع الثلثين" },
		unableToStartCameraScanner: {
			en: "Unable to start barcode scanner.",
			ar: "غير قادر على بدء تشغيل ماسح الباركود.",
		},
		walkInCustomer: { en: "Walk-in", ar: "عميل عابر" },
		webcamBarcodeScanner: {
			en: "Webcam Barcode Scanner",
			ar: "ماسح الباركود لكاميرا الويب",
		},
	},

	// Settings
	settings: {
		active: { en: "active", ar: "نشط" },
		addCategory: { en: "Add Category", ar: "أضف تصنيف" },
		addTechnician: { en: "Add Technician", ar: "إضافة فني" },
		adminRole: { en: "ADMIN", ar: "مسؤول" },
		autoReportScheduler: {
			en: "Auto Report Scheduler",
			ar: "جدولة التقارير التلقائية",
		},
		backupCompleted: { en: "Backup completed.", ar: "اكتمل النسخ الاحتياطي." },
		backupDatabase: {
			en: "Backup Database",
			ar: "نسخ احتياطي لقاعدة البيانات",
		},
		cannotDeleteCategoryWithProducts: {
			en: "You cannot delete categories that still have products. Reassign items first.",
			ar: "لا يمكنك حذف الفئات التي لا تزال تحتوي على منتجات. إعادة تعيين العناصر أولاً.",
		},
		cashierRole: { en: "CASHIER", ar: "كاشير" },
		cashierInvoiceVisibility: {
			en: "Cashier Invoice Visibility",
			ar: "رؤية الفواتير للكاشير",
		},
		cashierOwnInvoicesOnly: {
			en: "Limit cashier users to only their own invoices",
			ar: "قصر مستخدمي الكاشير على فواتيرهم فقط",
		},
		refundPinConfirmation: {
			en: "Refund PIN Confirmation",
			ar: "تأكيد رقم PIN لعمليات الاسترجاع",
		},
		requireCurrentUserPinForRefunds: {
			en: "Require current user PIN before any refund",
			ar: "طلب PIN المستخدم الحالي قبل أي عملية استرجاع",
		},
		categories: { en: "Categories", ar: "التصنيفات" },
		categoryCreated: { en: "Category created.", ar: "تم إنشاء الفئة." },
		categoryDeleted: { en: "Category deleted.", ar: "تم حذف الفئة." },
		categoryName: { en: "Category Name", ar: "اسم الفئة" },
		categoryNameExample: {
			en: "e.g. Screen Protectors",
			ar: "على سبيل المثال حماة الشاشة",
		},
		categoryNameRequired: {
			en: "Category name is required.",
			ar: "اسم الفئة مطلوب.",
		},
		categoryUpdated: { en: "Category updated.", ar: "تم تحديث الفئة." },
		changePin: { en: "Change PIN", ar: "تغيير PIN" },
		clearCurrentPinSetEmpty: {
			en: "Clear current PIN (set empty)",
			ar: "امسح PIN الحالي (سيبه فاضي)",
		},
		contactPerson: { en: "Contact person", ar: "الشخص الذي يمكن الاتصال به" },
		createPo: { en: "Create PO", ar: "إنشاء أمر الشراء" },
		createUser: { en: "Create User", ar: "إنشاء مستخدم" },
		currencyCode: { en: "Currency Code", ar: "رمز العملة" },
		currencySymbol: { en: "Currency Symbol", ar: "رمز العملة" },
		currentPinOptional: {
			en: "Current PIN (optional)",
			ar: "PIN الحالي (اختياري)",
		},
		databaseBackup: {
			en: "Database Backup",
			ar: "النسخ الاحتياطي لقاعدة البيانات",
		},
		databaseRestored: {
			en: "Database restored.",
			ar: "تمت استعادة قاعدة البيانات.",
		},
		defaultLowStockThreshold: {
			en: "Default Low Stock Threshold",
			ar: "عتبة المخزون المنخفض الافتراضية",
		},
		defaultTaxPercent: { en: "Default tax %", ar: "الضريبة الافتراضية %" },
		defaultTaxRatePercent: {
			en: "Default Tax Rate (%)",
			ar: "معدل الضريبة الافتراضي (%)",
		},
		deleteCategoryConfirm: { en: "Delete category", ar: "حذف الفئة" },
		deleteThisSupplierConfirm: {
			en: "Delete this supplier?",
			ar: "هل تريد حذف هذا المورد؟",
		},
		deleteThisTechnicianConfirm: {
			en: "Delete this technician?",
			ar: "هل تريد حذف هذا الفني؟",
		},
		deleteUserConfirm: { en: "Delete user", ar: "حذف المستخدم" },
		disable: { en: "Disable", ar: "تعطيل" },
		discountAlertThresholdPercent: {
			en: "Discount Alert Threshold (%)",
			ar: "حد تنبيه الخصم (%)",
		},
		displayName: { en: "Display Name", ar: "اسم العرض" },
		enable: { en: "Enable", ar: "تفعيل" },
		enableAutomaticReportGeneration: {
			en: "Enable automatic daily/monthly report generation (stub)",
			ar: "تفعيل إنشاء التقارير اليومي/الشهري تلقائيًا (تجريبي)",
		},
		enableTaxByDefault: {
			en: "Enable tax by default",
			ar: "تفعيل الضريبة بشكل افتراضي",
		},
		finishSetup: { en: "Finish Setup", ar: "إنهاء الإعداد" },
		firstLaunchSetup: { en: "First Launch Setup", ar: "الإعداد لأول مرة" },
		folderPathForGeneratedReports: {
			en: "Folder path for generated report files",
			ar: "مسار المجلد لملفات التقرير التي تم إنشاؤها",
		},
		generateDailyReport: {
			en: "Generate Daily Report",
			ar: "توليد التقرير اليومي",
		},
		generateMonthlyReport: {
			en: "Generate Monthly Report",
			ar: "إنشاء التقرير الشهري",
		},
		hidKeyboardScanner: {
			en: "HID (keyboard scanner)",
			ar: "HID (الماسح الضوئي للوحة المفاتيح)",
		},
		inactive: { en: "inactive", ar: "غير نشط" },
		inventoryCategories: {
			en: "Inventory Categories",
			ar: "تصنيفات المخزون",
		},
		invoiceNotesTemplate: {
			en: "Invoice Notes Template",
			ar: "نموذج ملاحظات الفاتورة",
		},
		invoicePrefix: { en: "Invoice Prefix", ar: "بادئة الفاتورة" },
		item: { en: "item", ar: "صنف" },
		itemsSuffix: { en: "item's", ar: "اصناف" },
		language: { en: "Language", ar: "لغة" },
		leaveBlankToKeepCurrentPin: {
			en: "leave blank to keep current PIN",
			ar: "سيبه فاضي عشان يحتفظ بـ PIN الحالي",
		},
		markReceived: { en: "Mark Received", ar: "تحديد كـ مستلم" },
		monthlySpendBudgetForPurchaseOrders: {
			en: "Monthly spend budget for purchase orders",
			ar: "ميزانية المشتريات الشهرية لأوامر الشراء",
		},
		newPinOptional: { en: "New PIN (optional)", ar: "PIN جديد (اختياري)" },
		newPinOptionalWithDigits: {
			en: "New PIN (optional, 4-6 digits if set)",
			ar: "PIN جديد (اختياري، من 4 لـ 6 أرقام)",
		},
		onlyAdminCanBackupRestore: {
			en: "Only admin users can run backup and restore.",
			ar: "بس الأدمن يقدر يعمل نسخ احتياطي واستعادة.",
		},
		onlyAdminCanCompleteSetup: {
			en: "Only admin users can complete setup.",
			ar: "بس الأدمن يقدر يكمل الإعداد.",
		},
		onlyAdminCanManageCategories: {
			en: "Only admin users can manage categories.",
			ar: "بس الأدمن يقدر يدير التصنيفات.",
		},
		onlyAdminCanManageUserAccounts: {
			en: "Only admin users can manage user accounts.",
			ar: "بس الأدمن يقدر يدير حسابات المستخدمين.",
		},
		onlyAdminCanUpdateSettings: {
			en: "Only admin can update settings.",
			ar: "بس الأدمن يقدر يحدّث الإعدادات.",
		},
		password: { en: "Password", ar: "كلمة المرور" },
		pinOptional: { en: "PIN (optional)", ar: "PIN (اختياري)" },
		pinOptionalWithDigits: {
			en: "PIN (optional, 4-6 digits if set)",
			ar: "PIN (اختياري، من 4 لـ 6 أرقام)",
		},
		pinUpdated: { en: "PIN updated.", ar: "تم تحديث PIN." },
		poItemsFormatLabel: {
			en: "PO Items (inventoryItemId,qty,unitCost per line)",
			ar: "عناصر أمر الشراء (inventoryItemId، الكمية، تكلفة الوحدة لكل سطر)",
		},
		poItemsFormatPlaceholder: {
			en: "Items format: inventoryItemId,qty,unitCost (one per line)",
			ar: "تنسيق العناصر: معرف عنصر المخزون، الكمية، تكلفة الوحدة (واحد لكل سطر)",
		},
		poNotes: { en: "PO Notes", ar: "ملاحظات أمر الشراء" },
		posAndScanner: { en: "POS & Scanner", ar: "POS والماسح الضوئي" },
		posConfigurationSaved: {
			en: "POS configuration saved.",
			ar: "تم حفظ تكوين POS.",
		},
		posTaxRatePercent: { en: "POS Tax Rate (%)", ar: "معدل ضريبة POS (%)" },
		posTaxScannerPrinter: {
			en: "POS, Tax, Scanner & Printer",
			ar: "POS والضريبة والماسح الضوئي والطابعة",
		},
		preferredPrinter: {
			en: "Preferred Printer",
			ar: "الطابعة المفضلة",
		},
		autoSelectPrinter: {
			en: "Auto-select printer",
			ar: "اختيار الطابعة تلقائيًا",
		},
		refreshPrinters: {
			en: "Refresh Printers",
			ar: "تحديث الطابعات",
		},
		noPrintersDetected: {
			en: "No printers detected in the system.",
			ar: "لم يتم العثور على طابعات في النظام.",
		},
		printerMode: { en: "Printer Mode", ar: "وضع الطابعة" },
		purchaseOrderCreated: {
			en: "Purchase order created.",
			ar: "تم إنشاء أمر الشراء.",
		},
		purchaseOrderReceived: {
			en: "Purchase order received.",
			ar: "تم استلام أمر الشراء.",
		},
		purchaseOrders: { en: "Purchase Orders", ar: "طلبات الشراء" },
		purchasingMonthlyBudget: {
			en: "Purchasing Monthly Budget",
			ar: "ميزانية المشتريات الشهرية",
		},
		reportOutputFolder: {
			en: "Report Output Folder",
			ar: "مجلد إخراج التقارير",
		},
		restoreDatabase: { en: "Restore Database", ar: "استعادة قاعدة البيانات" },
		role: { en: "Role", ar: "الدور" },
		saveDailySummaryPdfAutomatically: {
			en: "Save Daily Summary PDF automatically",
			ar: "حفظ ملخص اليوم PDF تلقائيًا",
		},
		saveMonthlyPlPdfAutomatically: {
			en: "Save Monthly P&L PDF automatically",
			ar: "حفظ تقرير الربح والخسارة الشهري PDF تلقائيًا",
		},
		savePosConfiguration: {
			en: "Save POS Configuration",
			ar: "حفظ إعدادات POS",
		},
		saveSettings: { en: "Save Settings", ar: "حفظ الإعدادات" },
		scannerMode: { en: "Scanner Mode", ar: "وضع الماسح الضوئي" },
		selectSupplier: { en: "Select supplier", ar: "اختار مورد" },
		sessionAutoLockMinutes: {
			en: "Session Auto-Lock Timeout (minutes)",
			ar: "مهلة القفل التلقائي للجلسة (بالدقائق)",
		},
		sessionAutoLockEnabled: {
			en: "Enable inactivity auto-lock",
			ar: "تفعيل القفل التلقائي عند عدم النشاط",
		},
		setShopInfoFinishSetup: {
			en: "Set your shop information to finish first-time setup.",
			ar: "قم بتعيين معلومات محلك لإنهاء الإعداد لأول مرة.",
		},
		settingsUpdated: { en: "Settings updated.", ar: "تم تحديث الإعدادات." },
		setupComplete: { en: "Setup complete.", ar: "تم تجهيز الإعدادات." },
		shopAddress: { en: "Shop Address", ar: "عنوان المحل" },
		shopAndInvoice: { en: "Shop & Invoice", ar: "المحل والفاتورة" },
		shopAndInvoiceSettings: {
			en: "Shop & Invoice Settings",
			ar: "إعدادات المحل والفاتورة",
		},
		shopEmail: { en: "Shop Email", ar: "إيميل المحل" },
		shopLogo: { en: "Shop Logo", ar: "شعار المحل" },
		shopName: { en: "Shop Name", ar: "اسم المحل" },
		shopPhone: { en: "Shop Phone", ar: "رقم موبايل المحل" },
		showDatabasePath: { en: "Show DB Path", ar: "إظهار مسار DB" },
		databasePathLabel: { en: "Database path:", ar: "مسار قاعدة البيانات:" },
		signedInAs: { en: "Signed in as", ar: "تم تسجيل الدخول باسم" },
		specialty: { en: "Specialty", ar: "التخصص" },
		standardPrinter: { en: "Standard printer", ar: "الطابعة القياسية" },
		supplierCreated: { en: "Supplier created.", ar: "تم إنشاء المورد." },
		supplierDeleted: { en: "Supplier deleted.", ar: "تم حذف المورد." },
		supplierUpdated: { en: "Supplier updated.", ar: "تم تحديث المورد." },
		editSupplier: { en: "Edit Supplier", ar: "تعديل المورد" },
		suspiciousDiscountThreshold: {
			en: "Suspicious discount threshold",
			ar: "عتبة الخصم المشبوهة",
		},
		taxDefault: { en: "Tax Default", ar: "الضريبة الافتراضية" },
		technicianCreated: { en: "Technician created.", ar: "تم إنشاء فني." },
		technicianDeleted: { en: "Technician deleted.", ar: "تم حذف الفني." },
		technicianUpdated: { en: "Technician updated.", ar: "تم تحديث الفني." },
		editTechnician: { en: "Edit Technician", ar: "تعديل الفني" },
		technicianRole: { en: "TECHNICIAN", ar: "فني" },
		theme: { en: "Theme", ar: "المظهر" },
		thermalPaper58mm: { en: "58mm", ar: "58 ملم" },
		thermalPaper80mm: { en: "80mm", ar: "80 ملم" },
		thermalPaperSize: { en: "Thermal Paper Size", ar: "حجم الورق الحراري" },
		thermalPrinter: { en: "Thermal printer", ar: "طابعة حرارية" },
		updateCategory: { en: "Update Category", ar: "تحديث التصنيف" },
		updatePin: { en: "Update PIN", ar: "تحديث PIN" },
		updateUser: { en: "Update User", ar: "تحديث المستخدم" },
		userAccountCreated: {
			en: "User account created.",
			ar: "تم إنشاء حساب المستخدم.",
		},
		userActivated: { en: "User activated.", ar: "تم تفعيل المستخدم." },
		userDeactivated: {
			en: "User deactivated.",
			ar: "تم إلغاء تنشيط المستخدم.",
		},
		userDeleted: { en: "User deleted.", ar: "تم حذف المستخدم." },
		userRoleFallback: { en: "USER", ar: "مستخدم" },
		userUpdated: { en: "User updated.", ar: "تم تحديث المستخدم." },
		webcamScanner: { en: "Webcam scanner", ar: "الماسح الضوئي لكاميرا الويب" },
	},

	// Status
	status: {
		stockLow: { en: "Low", ar: "قليل" },
		stockOk: { en: "In Stock", ar: "متوفر" },
		stockOut: { en: "Out", ar: "خلصان" },
		working: { en: "Working...", ar: "جاري التنفيذ..." },
	},

	// Theme
	theme: {
		dark: { en: "Dark", ar: "غامق" },
		light: { en: "Light", ar: "فاتح" },
	},

	// Time
	time: {
		due: {
			today: { en: "Due today", ar: "مستحق النهاردة" },
		},
		left: { en: "left", ar: "متبقي" },
		overdue: { en: "overdue", ar: "متأخر" },
		unit: {
			day: {
				plural: { en: "days", ar: "أيام" },
				singular: { en: "day", ar: "يوم" },
			},
			hour: {
				plural: { en: "hours", ar: "ساعات" },
				singular: { en: "hour", ar: "ساعة" },
			},
		},
	},

	// Top
	top: {
		search: {
			customers: { en: "Search customer", ar: "ابحث عن عميل" },
			default: { en: "Search", ar: "بحث" },
			expenses: { en: "Search expenses", ar: "ابحث في المصروفات" },
			inventory: { en: "Search inventory", ar: "ابحث في المخزون" },
			invoices: { en: "Search invoice", ar: "ابحث عن فاتورة" },
			purchaseOrders: {
				en: "Search purchase orders",
				ar: "ابحث في أوامر الشراء",
			},
			pos: { en: "Search products", ar: "ابحث بالاسم أو SKU أو الباركود" },
			refunds: { en: "Search refunds", ar: "ابحث عن مرتجع" },
			debts: { en: "Search debts", ar: "ابحث في الديون" },
			repairs: {
				en: "Search ticket, customer, or device",
				ar: "ابحث بالتذكرة أو العميل أو الجهاز",
			},
		},
	},

	// Users
	users: {
		accounts: { en: "User Accounts", ar: "حسابات المستخدمين" },
	},

	// Validation
	validation: {
		accountTemporarilyLocked: {
			en: "Your account is temporarily locked after multiple failed attempts. Try again shortly.",
			ar: "تم قفل حسابك مؤقتًا بعد محاولات فاشلة متعددة. حاول مرة أخرى بعد قليل.",
		},
		activeAdminRequired: {
			en: "At least one active admin account is required.",
			ar: "لازم يكون فيه حساب مسؤول واحد نشط على الأقل.",
		},
		adjustmentMustBeNonZero: {
			en: "Stock adjustment must be a non-zero whole number.",
			ar: "لازم قيمة تعديل المخزون تكون رقمًا صحيحًا غير صفر.",
		},
		amountMustBeGreaterThanZero: {
			en: "Amount must be greater than zero.",
			ar: "يجب أن يكون المبلغ أكبر من الصفر.",
		},
		atLeastOneCategoryRequired: {
			en: "At least one category must remain in the system.",
			ar: "لازم يفضل فيه فئة واحدة على الأقل في النظام.",
		},
		apiUnavailable: { en: "API is unavailable.", ar: "الـ API مش متاح حاليًا." },
		backupOutputPathRequired: {
			en: "Please choose where to save the backup file.",
			ar: "من فضلك اختار مكان حفظ ملف النسخة الاحتياطية.",
		},
		cannotDeleteOwnAccount: {
			en: "You cannot delete your own account while signed in.",
			ar: "لا يمكنك حذف حسابك الحالي أثناء تسجيل الدخول.",
		},
		cannotHoldEmptySale: {
			en: "You can’t hold an empty sale. Add at least one item first.",
			ar: "لا يمكن تعليق عملية بيع فارغة. أضف عنصرًا واحدًا على الأقل أولًا.",
		},
		categoryAlreadyExists: {
			en: "This category already exists.",
			ar: "هذه الفئة موجودة بالفعل.",
		},
		categoryNameTooLong: {
			en: "Category name is too long. Keep it under 40 characters.",
			ar: "اسم الفئة طويل جدًا. لازم يكون أقل من 40 حرفًا.",
		},
		categoryNotConfigured: {
			en: 'Category "{category}" is not configured yet. Add it from Settings first.',
			ar: 'الفئة "{category}" غير مضافة في الإعدادات بعد. أضفها أولًا.',
		},
		categoryNotFound: {
			en: "Category not found.",
			ar: "الفئة غير موجودة.",
		},
		categoryRequired: {
			en: "Category is required.",
			ar: "الفئة مطلوبة.",
		},
		electronicServicesDuplicateReference: {
			en: "Reference number is already used.",
			ar: "رقم المرجع مستخدم بالفعل.",
		},
		electronicServicesInsufficientProviderBalance: {
			en: "Provider balance is not enough for this transaction.",
			ar: "لا يوجد رصيد كافٍ في مزود الخدمة.",
		},
		electronicServicesInvalidAmount: {
			en: "Operation amount is invalid.",
			ar: "قيمة العملية غير صحيحة.",
		},
		electronicServicesInvalidPhone: {
			en: "Customer phone number is invalid.",
			ar: "رقم الهاتف غير صحيح.",
		},
		electronicServicesProviderDuplicate: {
			en: "Provider name already exists.",
			ar: "اسم المزود موجود بالفعل.",
		},
		electronicServicesProviderInactive: {
			en: "This provider is inactive.",
			ar: "لا يمكن تنفيذ العملية لأن المزود غير مفعل.",
		},
		electronicServicesProviderNotFound: {
			en: "Provider was not found.",
			ar: "المزود غير موجود.",
		},
		electronicServicesProviderRequired: {
			en: "Provider is required.",
			ar: "يجب اختيار مزود.",
		},
		electronicServicesReverseReasonRequired: {
			en: "Reverse reason is required.",
			ar: "يجب إدخال سبب الإلغاء أو العكس.",
		},
		electronicServicesServiceInactive: {
			en: "This service is inactive.",
			ar: "الخدمة غير مفعلة.",
		},
		electronicServicesServiceNotFound: {
			en: "Service was not found.",
			ar: "الخدمة غير موجودة.",
		},
		electronicServicesServiceRequired: {
			en: "Service is required.",
			ar: "يجب اختيار خدمة.",
		},
		electronicServicesTransactionAlreadyCancelled: {
			en: "This transaction cannot be reversed because it is already cancelled or reversed.",
			ar: "لا يمكن إلغاء عملية ملغاة أو معكوسة بالفعل.",
		},
		electronicServicesTransactionNotFound: {
			en: "Transaction was not found.",
			ar: "العملية غير موجودة.",
		},
		currentPinInvalid: {
			en: "Current PIN is incorrect.",
			ar: "رقم PIN الحالي غير صحيح.",
		},
		customerNameEmpty: {
			en: "Customer name cannot be empty.",
			ar: "اسم العميل لا يمكن يكون فارغ.",
		},
		customerNameRequired: {
			en: "Customer name is required.",
			ar: "اسم العميل مطلوب.",
		},
		customerNotFound: {
			en: "Customer not found.",
			ar: "العميل غير موجود.",
		},
		customerRequired: {
			en: "Please select a customer.",
			ar: "يرجى اختيار العميل.",
		},
		customerPhoneEmpty: {
			en: "Customer phone cannot be empty.",
			ar: "رقم العميل لا يمكن يكون فارغ.",
		},
		customerPhoneRequired: {
			en: "Customer phone is required.",
			ar: "رقم العميل مطلوب.",
		},
		customerPhoneAlreadyUsedByName: {
			en: 'Phone number "{phone}" is already used by customer "{customerName}".',
			ar: 'رقم الهاتف "{phone}" مستخدم بالفعل للعميل "{customerName}".',
		},
		customerHasLinkedRepairsOrInvoices: {
			en: "You can’t delete this customer because there are linked repair jobs or invoices. Delete linked repairs and invoices first.",
			ar: "ماينفعش تحذف العميل ده لأن فيه أوامر صيانة أو فواتير مرتبطة بيه. احذف أوامر الصيانة والفواتير المرتبطة الأول.",
		},
		customerResolutionFailed: {
			en: "Couldn’t resolve customer for this invoice. Please select a valid customer.",
			ar: "تعذر تحديد العميل لهذه الفاتورة. اختر عميلًا صحيحًا.",
		},
		customerUpdateNoFields: {
			en: "No customer updates were provided.",
			ar: "لا توجد بيانات محدثة للعميل.",
		},
		csvParseFailed: {
			en: "CSV parse failed: {message}",
			ar: "فشل تحليل CSV: {message}",
		},
		databaseSchemaMissing: {
			en: "Database structure is missing or damaged. Please restore backup.",
			ar: "هيكل قاعدة البيانات مفقود أو تالف. يرجى استعادة نسخة احتياطية.",
		},
		descriptionRequired: {
			en: "Description is required.",
			ar: "الوصف مطلوب.",
		},
		dueDateRequired: {
			en: "Please select a due date.",
			ar: "يرجى تحديد تاريخ الاستحقاق.",
		},
		deviceIssueRequired: {
			en: "Device details and issue description are required.",
			ar: "بيانات الجهاز ووصف المشكلة مطلوبين.",
		},
		expenseDescriptionRequired: {
			en: "Expense description is required.",
			ar: "وصف المصروف مطلوب.",
		},
		expenseNotFound: {
			en: "Expense record not found.",
			ar: "سجل المصروف غير موجود.",
		},
		failedToLoadApp: { en: "Failed to load app.", ar: "فشل تحميل التطبيق." },
		holdSaleFailed: {
			en: "Couldn’t hold this sale. Please try again.",
			ar: "تعذر تعليق هذه العملية. حاول مرة أخرى.",
		},
		heldSaleNotFound: {
			en: "Held sale not found.",
			ar: "البيع المعلّق غير موجود.",
		},
		insufficientStockForItem: {
			en: 'Not enough stock for "{itemName}".',
			ar: 'المخزون غير كافٍ للعنصر "{itemName}".',
		},
		invalidCapturedImagePayload: {
			en: "Invalid captured image payload.",
			ar: "حمولة الصورة الملتقطة غير صالحة.",
		},
		invalidDateValue: {
			en: "Invalid date value.",
			ar: "قيمة التاريخ غير صالحة.",
		},
		invalidInvoiceStatus: {
			en: "Invalid invoice status.",
			ar: "حالة الفاتورة غير صالحة.",
		},
		invalidReportDateRange: {
			en: "Invalid report date range.",
			ar: "النطاق الزمني للتقرير غير صالح.",
		},
		invalidRepairStatus: {
			en: "Invalid repair status.",
			ar: "حالة الصيانة غير صالحة.",
		},
		invalidStockAdjustmentReason: {
			en: "Invalid stock adjustment reason.",
			ar: "سبب تعديل المخزون غير صالح.",
		},
		invalidUserRole: {
			en: "Invalid user role.",
			ar: "دور المستخدم غير صالح.",
		},
		inventoryImagePathMissing: {
			en: "Selected inventory image file was not found.",
			ar: "ملف صورة المنتج المختار غير موجود.",
		},
		inventoryItemInUseCannotDelete: {
			en: "This item cannot be deleted because it is already used in sales or repairs.",
			ar: "لا يمكن حذف هذا الصنف لأنه مستخدم بالفعل في مبيعات أو صيانة.",
		},
		inventoryItemNotFound: {
			en: "Inventory item not found (ID: {itemId}).",
			ar: "صنف المخزون غير موجود (المعرف: {itemId}).",
		},
		inventoryNameRequired: {
			en: "Item name is required.",
			ar: "اسم الصنف مطلوب.",
		},
		inventoryNameSkuRequired: {
			en: "Item name and SKU are required.",
			ar: "اسم الصنف وSKU مطلوبان.",
		},
		inventorySelectionUnavailable: {
			en: "One or more selected items are no longer available.",
			ar: "عنصر أو أكثر من العناصر المحددة لم يعد متاحًا.",
		},
		inventorySkuRequired: {
			en: "Item SKU is required.",
			ar: "SKU للصنف مطلوب.",
		},
		inventoryDuplicateSku: {
			en: 'An inventory item with SKU "{sku}" already exists.',
			ar: 'يوجد صنف بالفعل بالرمز "{sku}".',
		},
		inventoryDuplicateName: {
			en: 'An inventory item with the name "{name}" already exists.',
			ar: 'يوجد صنف بالفعل بالاسم "{name}".',
		},
		inventoryDuplicateBarcode: {
			en: 'An inventory item with barcode "{barcode}" already exists.',
			ar: 'يوجد منتج آخر بنفس الباركود "{barcode}". استخدم باركود مختلفًا.',
		},
		inventoryDuplicateDetails: {
			en: 'An inventory item with these details already exists (SKU: "{sku}").',
			ar: 'يوجد صنف بالفعل بنفس التفاصيل (SKU: "{sku}").',
		},
		invoiceCreationReferenceRequired: {
			en: "Provide repair job, sale, or customer before creating an invoice.",
			ar: "لازم تحدد صيانة أو بيع أو عميل قبل إنشاء الفاتورة.",
		},
		invoiceNotFound: {
			en: "Invoice not found.",
			ar: "الفاتورة غير موجودة.",
		},
		invoiceAlreadyCreatedForRepair: {
			en: "An invoice has already been created for this repair. You can view the existing invoice.",
			ar: "تم إنشاء فاتورة لهذا الطلب بالفعل، يمكنك عرض الفاتورة من هنا.",
		},
		invoiceRepairSaleConflict: {
			en: "Repair and sale are already linked to different invoices.",
			ar: "الصيانة والبيع مرتبطين بالفعل بفواتير مختلفة.",
		},
		invoiceSubtotalRequired: {
			en: "Invoice subtotal is required.",
			ar: "المجموع الفرعي للفاتورة مطلوب.",
		},
		loginRequired: {
			en: "Please log in first.",
			ar: "من فضلك سجل دخول الأول.",
		},
		loginFailed: {
			en: "Invalid username or PIN.",
			ar: "اسم المستخدم أو PIN غلط.",
		},
		licenseActivationRequired: {
			en: "A valid license is required before using the app.",
			ar: "يلزم وجود ترخيص صالح قبل استخدام التطبيق.",
		},
		licenseActivationCodeRequired: {
			en: "Activation code is required.",
			ar: "رمز التفعيل مطلوب.",
		},
		licenseActivationFailed: {
			en: "License activation failed. Verify code and try again.",
			ar: "فشل تفعيل الترخيص. تحقق من الرمز وحاول مرة أخرى.",
		},
		licenseActivationServerError: {
			en: "Could not reach activation server.",
			ar: "تعذر الوصول إلى خادم التفعيل.",
		},
		licenseExpired: {
			en: "License has expired.",
			ar: "انتهت صلاحية الترخيص.",
		},
		licenseFeatureNotEnabled: {
			en: "This licensed feature is not enabled for your account.",
			ar: "هذه الميزة غير مفعلة في الترخيص الحالي.",
		},
		licenseInvalid: {
			en: "License is invalid or corrupted.",
			ar: "الترخيص غير صالح أو تالف.",
		},
		licenseMachineMismatch: {
			en: "License does not match this machine.",
			ar: "الترخيص لا يطابق هذا الجهاز.",
		},
		licenseNotYetValid: {
			en: "License is not yet valid.",
			ar: "الترخيص غير صالح بعد.",
		},
		licensePublicKeyMissing: {
			en: "License verification key is missing in app configuration.",
			ar: "مفتاح التحقق من الترخيص مفقود في إعدادات التطبيق.",
		},
		licenseServerNotConfigured: {
			en: "Activation server endpoint is not configured.",
			ar: "لم يتم إعداد عنوان خادم التفعيل.",
		},
		licenseSecureStorageUnavailable: {
			en: "Secure OS storage is unavailable for license data.",
			ar: "التخزين الآمن للنظام غير متاح لبيانات الترخيص.",
		},
		licenseOfflineCheckInRequired: {
			en: "Online license check-in is required.",
			ar: "يلزم تحقق الترخيص عبر الإنترنت.",
		},
		noInventoryCategoriesConfigured: {
			en: "No inventory categories are configured yet.",
			ar: "لا توجد فئات مخزون مضافة حتى الآن.",
		},
		notEnoughStock: {
			en: "Not enough stock available.",
			ar: "المخزون غير كافٍ.",
		},
		minQuantityWholeNumberAtLeastOne: {
			en: "Min quantity must be a whole number of at least 1.",
			ar: "يجب أن تكون الكمية الدنيا عددًا صحيحًا لا يقل عن 1.",
		},
		nameRequired: { en: "Name is required.", ar: "الاسم مطلوب." },
		notAllowedAction: {
			en: "You are not allowed to perform this action.",
			ar: "غير مسموح لك بتنفيذ هذا الإجراء.",
		},
		notAllowedViewReport: {
			en: "You are not allowed to view this report.",
			ar: "غير مسموح لك بمشاهدة هذا التقرير.",
		},
		operationFailedFriendly: {
			en: "Something went wrong. Please try again or contact admin if it keeps happening.",
			ar: "حصلت مشكلة غير متوقعة. حاول مرة ثانية أو تواصل مع المسؤول لو استمرت.",
		},
		operationFailedWithReason: {
			en: "Couldn’t complete the action: {reason}",
			ar: "تعذر إتمام العملية: {reason}",
		},
		operationFailed: { en: "Operation failed.", ar: "حصلت مشكلة في العملية." },
		databaseLocked: {
			en: "Database is busy right now. Try again in a few moments.",
			ar: "قاعدة البيانات مشغولة الآن، حاول مرة أخرى بعد لحظات.",
		},
		duplicateName: {
			en: "This name already exists.",
			ar: "هذا الاسم موجود بالفعل.",
		},
		fieldRequired: {
			en: "This field is required.",
			ar: "هذا الحقل مطلوب.",
		},
		phoneRequired: { en: "Phone is required.", ar: "الهاتف مطلوب." },
		phoneInvalid: {
			en: "Please enter a valid phone number.",
			ar: "يرجى إدخال رقم هاتف صحيح.",
		},
		paymentMethodRequired: {
			en: "Please select a payment method.",
			ar: "يرجى اختيار طريقة الدفع.",
		},
		priceChangeReasonRequired: {
			en: "Price change reason is required when price is updated.",
			ar: "سبب تغيير السعر مطلوب عند تحديث السعر.",
		},
		priceRequiredValid: {
			en: "Please enter a valid price.",
			ar: "يرجى إدخال سعر صحيح.",
		},
		pinDigitsRequired: {
			en: "{field} must be 4 to 6 digits.",
			ar: "{field} يجب أن يكون من 4 إلى 6 أرقام.",
		},
		pinOptionalDigits: {
			en: "PIN must be empty or 4-6 digits.",
			ar: "يجب أن يكون PIN فارغًا أو مكونًا من 4 إلى 6 أرقام.",
		},
		positiveIntegerRequired: {
			en: "{field} must be a valid positive number.",
			ar: "{field} يجب أن يكون رقمًا موجبًا صحيحًا.",
		},
		purchaseOrderCreateLoadFailed: {
			en: "Purchase order was created but couldn’t be loaded. Refresh and try again.",
			ar: "تم إنشاء أمر الشراء لكن تعذر تحميله. حدّث الصفحة وحاول مرة أخرى.",
		},
		purchaseOrderItemsRequired: {
			en: "Purchase order must include at least one item.",
			ar: "لازم أمر الشراء يحتوي على عنصر واحد على الأقل.",
		},
		purchaseOrderSupplierRequired: {
			en: "Please select a supplier before creating the purchase order.",
			ar: "يرجى اختيار المورد قبل إنشاء أمر الشراء.",
		},
		purchaseOrderProductRequired: {
			en: "Please add at least one product.",
			ar: "يرجى إضافة منتج واحد على الأقل.",
		},
		purchaseOrderItemNotFound: {
			en: "Purchase order item was not found in inventory (ID: {itemId}).",
			ar: "صنف أمر الشراء غير موجود في المخزون (المعرف: {itemId}).",
		},
		purchaseOrderNotFound: {
			en: "Purchase order not found.",
			ar: "أمر الشراء غير موجود.",
		},
		purchaseOrderReceiveLoadFailed: {
			en: "Purchase order was received but couldn’t be loaded. Refresh and try again.",
			ar: "تم استلام أمر الشراء لكن تعذر تحميله. حدّث الصفحة وحاول مرة أخرى.",
		},
		refundPinRequired: {
			en: "Current PIN is required to process refund.",
			ar: "مطلوب PIN الحالي لتنفيذ الاسترجاع.",
		},
		refundPinInvalid: {
			en: "Current PIN is invalid.",
			ar: "PIN الحالي غير صحيح.",
		},
		refundNotFound: {
			en: "Refund record not found.",
			ar: "سجل الاسترجاع غير موجود.",
		},
		repairInvoiceNotFound: {
			en: "Repair invoice not found.",
			ar: "فاتورة الصيانة غير موجودة.",
		},
		repairJobNotFound: {
			en: "Repair job not found.",
			ar: "طلب الصيانة غير موجود.",
		},
		repairPartSelectionRequired: {
			en: "Select part from inventory or enter manual part name.",
			ar: "اختار قطعة من المخزون أو اكتب اسم القطعة اليدوي.",
		},
		repairPartNotFound: {
			en: "Repair part not found.",
			ar: "قطعة الصيانة غير موجودة.",
		},
		repairTicketCustomerRequired: {
			en: "A customer is required to create a new repair ticket.",
			ar: "لازم تحديد عميل لإنشاء تذكرة صيانة جديدة.",
		},
		restoreFileNotFound: {
			en: "Restore file was not found. Please select a valid file.",
			ar: "ملف الاستعادة غير موجود. اختر ملفًا صحيحًا.",
		},
		restoreSourcePathRequired: {
			en: "Please choose a restore file first.",
			ar: "من فضلك اختر ملف الاستعادة أولًا.",
		},
		saleMustIncludeItems: {
			en: "Sale must include at least one item.",
			ar: "عملية البيع لازم تحتوي على عنصر واحد على الأقل.",
		},
		saleNotFound: {
			en: "Sale not found.",
			ar: "عملية البيع غير موجودة.",
		},
		saleReceivedAmountTooLow: {
			en: "Received payment is lower than the sale total. Increase received amount or adjust split payments.",
			ar: "المبلغ المستلم أقل من إجمالي قيمة البيع. زوّد المبلغ المستلم أو عدّل مبالغ الدفع المقسّم.",
		},
		saleReceivedAmountTooLowWithAmounts: {
			en: "Received payment ({receivedAmount}) is lower than sale total ({saleTotal}). Increase received amount or adjust split payments.",
			ar: "المبلغ المستلم ({receivedAmount}) أقل من إجمالي قيمة البيع ({saleTotal}). زوّد المبلغ المستلم أو عدّل مبالغ الدفع المقسّم.",
		},
		selectedPhotoPathMissing: {
			en: "Selected photo file was not found.",
			ar: "ملف الصورة المحدد غير موجود.",
		},
		quantityWholeNumberAtLeastOne: {
			en: "Quantity must be a whole number of at least 1.",
			ar: "يجب أن تكون الكمية عددًا صحيحًا لا يقل عن 1.",
		},
		quantityRequiredValid: {
			en: "Please enter a valid quantity.",
			ar: "يرجى إدخال كمية صحيحة.",
		},
		quantityWholeNumberZeroOrGreater: {
			en: "Quantity must be a whole number 0 or greater.",
			ar: "يجب أن تكون الكمية عددًا صحيحًا 0 أو أكبر.",
		},
		returnItemNotFound: {
			en: "Sale item not found.",
			ar: "عنصر البيع غير موجود.",
		},
		returnItemsRequired: {
			en: "A return must include at least one item.",
			ar: "يجب أن يحتوي الاسترجاع على عنصر واحد على الأقل.",
		},
		returnNotAllowedForVoidedSale: {
			en: "Cannot return items for a voided sale.",
			ar: "لا يمكن استرجاع عناصر من عملية بيع ملغاة.",
		},
		returnQuantityExceedsAvailable: {
			en: "Return quantity exceeds available quantity.",
			ar: "كمية الاسترجاع تتجاوز الكمية المتاحة.",
		},
		nonNegativeIntegerRequired: {
			en: "{field} must be a valid non-negative number.",
			ar: "{field} يجب أن يكون رقمًا صحيحًا غير سالب.",
		},
		pinOptionalDigitsField: {
			en: "{field} must be empty or 4-6 digits.",
			ar: "{field} يجب أن يكون فارغًا أو من 4 إلى 6 أرقام.",
		},
		reportEndDateOnOrAfterStart: {
			en: "Report end date must be on or after start date.",
			ar: "يجب أن يكون تاريخ انتهاء التقرير في تاريخ البدء أو بعده.",
		},
		reportTypeRequired: {
			en: "Report type is required.",
			ar: "نوع التقرير مطلوب.",
		},
		reportTypeUnsupportedExport: {
			en: "This report type is not supported for export.",
			ar: "نوع التقرير ده غير مدعوم للتصدير.",
		},
		sessionExpiredReLogin: {
			en: "Your session has expired. Please log in again.",
			ar: "الجلسة انتهت. من فضلك سجل دخول تاني.",
		},
		shopNameAndPhoneRequired: {
			en: "Shop name and phone are required.",
			ar: "اسم المحل ورقم الموبايل مطلوبين.",
		},
		stockCannotBeNegative: {
			en: "Stock cannot go below zero.",
			ar: "المخزون لا يمكن أن يكون أقل من صفر.",
		},
		supplierFieldsRequired: {
			en: "Supplier name is required.",
			ar: "اسم المورد مطلوب.",
		},
		supplierNameExists: {
			en: "A supplier with this name already exists.",
			ar: "يوجد مورد بهذا الاسم بالفعل.",
		},
		supplierNotFound: {
			en: "Supplier not found.",
			ar: "المورد غير موجود.",
		},
		supplierMissingOrDeleted: {
			en: "Selected supplier does not exist or was deleted.",
			ar: "المورد المحدد غير موجود أو تم حذفه.",
		},
		stockQuantityExceeded: {
			en: "Requested quantity is greater than available stock.",
			ar: "الكمية المطلوبة أكبر من المتاح في المخزون.",
		},
		skuRequired: { en: "SKU is required.", ar: "مطلوب SKU." },
		technicianFieldsRequired: {
			en: "Technician name, phone, and specialty are required.",
			ar: "اسم الفني ورقمه والتخصص مطلوبين.",
		},
		technicianNotFound: {
			en: "Technician not found.",
			ar: "الفني غير موجود.",
		},
		unsupportedReportType: {
			en: "Unsupported report type.",
			ar: "نوع التقرير غير مدعوم.",
		},
		unlockFailed: { en: "Unlock failed.", ar: "فشل فتح القفل." },
		userNotFound: {
			en: "User account not found.",
			ar: "حساب المستخدم غير موجود.",
		},
		usernameAlreadyExists: {
			en: "This username is already taken.",
			ar: "اسم المستخدم ده مستخدم بالفعل.",
		},
		usernameRequired: {
			en: "Username is required.",
			ar: "اسم المستخدم مطلوب.",
		},
	},
};

const isTranslationEntry = (value: TranslationNode | TranslationEntry): value is TranslationEntry =>
	typeof value === "object" &&
	value !== null &&
	"en" in value &&
	"ar" in value &&
	typeof value.en === "string" &&
	typeof value.ar === "string";

const flattenTranslations = (
	node: TranslationNode,
	prefix = "",
	output: Record<string, TranslationEntry> = {},
): Record<string, TranslationEntry> => {
	for (const [key, value] of Object.entries(node)) {
		const nextKey = prefix ? `${prefix}.${key}` : key;
		if (isTranslationEntry(value)) {
			output[nextKey] = value;
			continue;
		}
		flattenTranslations(value, nextKey, output);
	}
	return output;
};

const FLAT_TRANSLATIONS = flattenTranslations(UI_TRANSLATIONS);

const RAW_ERROR_MESSAGE_KEY_MAP: Record<string, string> = {
	"A sale must include at least one item.": "validation.saleMustIncludeItems",
	"Account is temporarily locked due to failed logins.": "validation.accountTemporarilyLocked",
	"Adjustment must be a non-zero integer.": "validation.adjustmentMustBeNonZero",
	"Another category with this name already exists.": "validation.categoryAlreadyExists",
	"At least one active admin user is required.": "validation.activeAdminRequired",
	"At least one category is required.": "validation.atLeastOneCategoryRequired",
	"Backup output path is required.": "validation.backupOutputPathRequired",
	"Cannot hold an empty sale.": "validation.cannotHoldEmptySale",
	"Cannot refund a void invoice.": "invoices.cannotRefundVoidInvoice",
	"لا يمكن حذف فاتورة بيع مباشرة. استخدم إلغاء/مرتجع البيع حتى يتم تحديث المخزون والديون والتقارير معاً.":
		"invoices.cannotDeleteSaleInvoiceDirectly",
	"Category already exists.": "validation.categoryAlreadyExists",
	"Category is required.": "validation.categoryRequired",
	"Category name is required.": "settings.categoryNameRequired",
	"Category name must be 40 characters or fewer.": "validation.categoryNameTooLong",
	"Category not found.": "validation.categoryNotFound",
	"Current PIN is invalid.": "validation.currentPinInvalid",
	"Customer could not be resolved for invoice.": "validation.customerResolutionFailed",
	"Customer is required for new repair tickets.": "validation.repairTicketCustomerRequired",
	"Customer is required.": "validation.customerRequired",
	"Customer name cannot be empty.": "validation.customerNameEmpty",
	"Customer name is required.": "validation.customerNameRequired",
	"Customer not found.": "validation.customerNotFound",
	"Customer phone cannot be empty.": "validation.customerPhoneEmpty",
	"Customer phone is required.": "validation.customerPhoneRequired",
	"Cannot delete customer with linked repair jobs or invoices. Delete linked repairs and invoices first.":
		"validation.customerHasLinkedRepairsOrInvoices",
	"Database schema is missing.": "validation.databaseSchemaMissing",
	"Device info and issue description are required.": "validation.deviceIssueRequired",
	"Due date is required.": "validation.dueDateRequired",
	"Default walk-in customer cannot be deleted.": "customers.defaultCustomerCannotBeDeleted",
	"Default walk-in customer cannot be modified.": "customers.defaultCustomerCannotBeModified",
	"Expense description is required.": "validation.expenseDescriptionRequired",
	"Expense not found.": "validation.expenseNotFound",
	"Failed to hold sale.": "validation.holdSaleFailed",
	"Held sale not found.": "validation.heldSaleNotFound",
	"Invalid date value provided.": "validation.invalidDateValue",
	"Invalid invoice status.": "validation.invalidInvoiceStatus",
	"Invalid repair status.": "validation.invalidRepairStatus",
	"Invalid stock adjustment reason.": "validation.invalidStockAdjustmentReason",
	"Invalid user role.": "validation.invalidUserRole",
	"Invalid username or PIN.": "validation.loginFailed",
	"Inventory item SKU cannot be empty.": "validation.inventorySkuRequired",
	"Inventory item name and SKU are required.": "validation.inventoryNameSkuRequired",
	"Inventory item name cannot be empty.": "validation.inventoryNameRequired",
	"Inventory item not found.": "validation.inventoryItemNotFound",
	"Invoice not found.": "validation.invoiceNotFound",
	"Repair job already has an invoice.": "validation.invoiceAlreadyCreatedForRepair",
	"Invoice subtotal is required.": "validation.invoiceSubtotalRequired",
	"No customer fields were provided for update.": "validation.customerUpdateNoFields",
	"No inventory categories are configured.": "validation.noInventoryCategoriesConfigured",
	"No paid amount is available to refund.": "invoices.noPaidAmountToRefund",
	"Not enough stock available.": "validation.notEnoughStock",
	"No printers available on the network": "main.noPrintersAvailable",
	"No printers available on the network.": "main.noPrintersAvailable",
	"One of the selected inventory items no longer exists.": "validation.inventorySelectionUnavailable",
	"Payment method is required.": "validation.paymentMethodRequired",
	"Price change reason is required.": "validation.priceChangeReasonRequired",
	"Provide repairJobId, saleId, or customerId for invoice creation.": "validation.invoiceCreationReferenceRequired",
	"Purchase order created but could not be loaded.": "validation.purchaseOrderCreateLoadFailed",
	"Purchase order must contain at least one item.": "validation.purchaseOrderItemsRequired",
	"Purchase order not found.": "validation.purchaseOrderNotFound",
	"Purchase order received but could not be loaded.": "validation.purchaseOrderReceiveLoadFailed",
	"Refund amount cannot exceed amount paid.": "invoices.refundAmountExceedsPaid",
	"Refund amount must be greater than zero.": "invoices.refundAmountInvalid",
	"Refund not found.": "validation.refundNotFound",
	"Repair and sale are already linked to different invoices.": "validation.invoiceRepairSaleConflict",
	"Repair invoice not found.": "validation.repairInvoiceNotFound",
	"Repair job not found.": "validation.repairJobNotFound",
	"Return quantity exceeds available quantity.": "validation.returnQuantityExceedsAvailable",
	"Sale item not found.": "validation.returnItemNotFound",
	"A return must include at least one item.": "validation.returnItemsRequired",
	"Cannot return items for a voided sale.": "validation.returnNotAllowedForVoidedSale",
	"Restore file does not exist.": "validation.restoreFileNotFound",
	"Restore source path is required.": "validation.restoreSourcePathRequired",
	"Sale not found.": "validation.saleNotFound",
	"Selected inventory image path does not exist.": "validation.inventoryImagePathMissing",
	"Selected photo path does not exist.": "validation.selectedPhotoPathMissing",
	"Stock cannot become negative.": "validation.stockCannotBeNegative",
	"Supplier name, contact person, and phone are required.": "validation.supplierFieldsRequired",
	"Supplier name is required.": "validation.supplierFieldsRequired",
	"Supplier name already exists.": "validation.supplierNameExists",
	"Supplier not found.": "validation.supplierNotFound",
	"Technician name, phone, and specialty are required.": "validation.technicianFieldsRequired",
	"Technician not found.": "validation.technicianNotFound",
	"Total received amount is lower than the sale total": "validation.saleReceivedAmountTooLow",
	"Total received amount is lower than the sale total.": "validation.saleReceivedAmountTooLow",
	"Unsupported report type for export.": "validation.reportTypeUnsupportedExport",
	"User not found.": "validation.userNotFound",
	"Username already exists.": "validation.usernameAlreadyExists",
	"Username is required.": "validation.usernameRequired",
	"You cannot delete your own account while logged in.": "validation.cannotDeleteOwnAccount",
	"validation.licenseActivationRequired": "license.reason.activationRequired",
	"validation.licenseMachineMismatch": "license.reason.machineMismatch",
	"validation.licenseExpired": "license.reason.expired",
	"validation.licenseTrialExpired": "license.reason.trialExpired",
	"validation.licenseTrialStateInvalid": "license.reason.validationFailed",
	"validation.licensePublicKeyMissing": "license.reason.publicKeyMissing",
	"validation.licenseClockRollback": "license.reason.clockRollback",
	"validation.licenseOfflineCheckInRequired": "license.reason.offlineCheckInRequired",
	"validation.licenseNotYetValid": "license.reason.notYetValid",
	"validation.licenseInvalid": "license.reason.validationFailed",
};

const toNormalizedRawError = (message: string) =>
	`${message ?? ""}`
		.trim()
		.replace(/^Error:\s*/i, "")
		.replace(/^Error occurred in handler for ["'][^"']+["']:\s*/i, "")
		.replace(/^Error invoking remote method ["'][^"']+["']:\s*/i, "")
		.replace(/^Error invoking remote method [^:]+:\s*/i, "")
		.replace(/^Error:\s*/i, "")
		.split(/\r?\n/)[0]
		.trim();

type ErrorResolution = {
	key: string;
	values?: Record<string, string>;
	type?: "validation" | "business" | "database" | "unexpected";
	field?: string;
};

const resolveErrorMessage = (message: string): ErrorResolution => {
	const normalizedMessage = toNormalizedRawError(message);
	if (!normalizedMessage) {
		return { key: "validation.operationFailedFriendly" };
	}
	if (FLAT_TRANSLATIONS[normalizedMessage]) {
		return { key: normalizedMessage };
	}

	const directKey = RAW_ERROR_MESSAGE_KEY_MAP[normalizedMessage];
	if (directKey) {
		return { key: directKey, type: "validation" };
	}

	const directValidationKey = normalizedMessage.match(/^(validation\.[a-zA-Z0-9_.-]+)/)?.[1];
	if (directValidationKey && FLAT_TRANSLATIONS[directValidationKey]) {
		return { key: directValidationKey, type: "validation" };
	}

	if (/SQLITE_BUSY|database is locked|database locked/i.test(normalizedMessage)) {
		return { key: "validation.databaseLocked", type: "database" };
	}

	if (/foreign key/i.test(normalizedMessage) && /supplier/i.test(normalizedMessage)) {
		return {
			key: "validation.supplierMissingOrDeleted",
			type: "business",
			field: "supplierId",
		};
	}

	if (/stock|quantity/i.test(normalizedMessage) && /insufficient|not enough|exceed|greater/i.test(normalizedMessage)) {
		return { key: "validation.stockQuantityExceeded", type: "business" };
	}

	if (/due date/i.test(normalizedMessage) && /required|missing/i.test(normalizedMessage)) {
		return {
			key: "validation.dueDateRequired",
			type: "validation",
			field: "dueDate",
		};
	}

	if (/payment method/i.test(normalizedMessage) && /required|missing|select/i.test(normalizedMessage)) {
		return {
			key: "validation.paymentMethodRequired",
			type: "validation",
			field: "paymentMethod",
		};
	}

	if (/phone/i.test(normalizedMessage) && /invalid|valid/i.test(normalizedMessage)) {
		return {
			key: "validation.phoneInvalid",
			type: "validation",
			field: "phone",
		};
	}

	if (/duplicate|unique constraint|P2002/i.test(normalizedMessage) && /name/i.test(normalizedMessage)) {
		return {
			key: "validation.duplicateName",
			type: "validation",
			field: "name",
		};
	}

	if (/required|required field|cannot be empty|missing/i.test(normalizedMessage)) {
		return { key: "validation.fieldRequired", type: "validation" };
	}

	let match = normalizedMessage.match(
		/^Phone number "(.+?)" is already used by customer "(.+?)"(?: \(ID:\s*\d+\))?\.?$/i,
	);
	if (match) {
		return {
			key: "validation.customerPhoneAlreadyUsedByName",
			type: "validation",
			field: "phone",
			values: {
				phone: match[1],
				customerName: match[2],
			},
		};
	}

	match = normalizedMessage.match(
		/^Total received amount(?: \(([^)]+)\))? is lower than the sale total(?: \(([^)]+)\))?\.?$/i,
	);
	if (match) {
		const receivedAmount = match[1];
		const saleTotal = match[2];
		if (receivedAmount && saleTotal) {
			return {
				key: "validation.saleReceivedAmountTooLowWithAmounts",
				values: { receivedAmount, saleTotal },
			};
		}
		return { key: "validation.saleReceivedAmountTooLow", type: "validation" };
	}

	match = normalizedMessage.match(/^Category "(.+)" does not exist\. Add it from Settings > Categories first\.$/i);
	if (match) {
		return {
			key: "validation.categoryNotConfigured",
			type: "business",
			values: { category: match[1] },
		};
	}

	match = normalizedMessage.match(
		/^Cannot delete this inventory item because it is already used in repairs or sales\.$/i,
	);
	if (match) {
		return {
			key: "validation.inventoryItemInUseCannotDelete",
			type: "business",
		};
	}

	match = normalizedMessage.match(/^CSV parse failed:\s*(.+)$/i);
	if (match) {
		return {
			key: "validation.csvParseFailed",
			type: "validation",
			values: { message: match[1] },
		};
	}

	match = normalizedMessage.match(/^Insufficient stock for (.+)\.$/i);
	if (match) {
		return {
			key: "validation.insufficientStockForItem",
			type: "business",
			values: { itemName: match[1] },
		};
	}

	match = normalizedMessage.match(/^Inventory item (\d+) not found\.$/i);
	if (match) {
		return {
			key: "validation.inventoryItemNotFound",
			type: "business",
			values: { itemId: match[1] },
		};
	}

	match = normalizedMessage.match(/^Inventory item (\d+) not found for purchase order\.$/i);
	if (match) {
		return {
			key: "validation.purchaseOrderItemNotFound",
			type: "business",
			field: "inventoryItemId",
			values: { itemId: match[1] },
		};
	}

	match = normalizedMessage.match(/^An inventory item with SKU "(.+)" already exists\.$/i);
	if (match) {
		return {
			key: "validation.inventoryDuplicateSku",
			type: "validation",
			field: "sku",
			values: { sku: match[1] },
		};
	}

	match = normalizedMessage.match(/^An inventory item with the name "(.+)" already exists\.$/i);
	if (match) {
		return {
			key: "validation.inventoryDuplicateName",
			type: "validation",
			field: "name",
			values: { name: match[1] },
		};
	}

	match = normalizedMessage.match(/^An inventory item with barcode "(.+)" already exists\.$/i);
	if (match) {
		return {
			key: "validation.inventoryDuplicateBarcode",
			type: "validation",
			values: { barcode: match[1] },
		};
	}

	match = normalizedMessage.match(/^An inventory item with these details already exists \(SKU: "(.+)"\)\.$/i);
	if (match) {
		return {
			key: "validation.inventoryDuplicateDetails",
			type: "validation",
			field: "sku",
			values: { sku: match[1] },
		};
	}

	match = normalizedMessage.match(/^(.+) must be a positive integer\.$/i);
	if (match) {
		return {
			key: "validation.positiveIntegerRequired",
			type: "validation",
			values: { field: match[1] },
		};
	}

	match = normalizedMessage.match(/^(.+) must be a non-negative integer\.$/i);
	if (match) {
		return {
			key: "validation.nonNegativeIntegerRequired",
			type: "validation",
			values: { field: match[1] },
		};
	}

	match = normalizedMessage.match(/^(.+) must be 4-6 digits\.$/i);
	if (match) {
		return {
			key: "validation.pinDigitsRequired",
			type: "validation",
			values: { field: match[1] },
		};
	}

	match = normalizedMessage.match(/^(.+) must be 4-6 digits when provided\.$/i);
	if (match) {
		return {
			key: "validation.pinOptionalDigitsField",
			type: "validation",
			values: { field: match[1] },
		};
	}

	return { key: "validation.operationFailedFriendly", type: "unexpected" };
};

const formatMessageWithValues = (template: string, values: Record<string, string> = {}) =>
	template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, key) => (values[key] !== undefined ? values[key] : ""));

export const resolveInitialLanguage = (): UiLanguage => {
	const storedValue = window.localStorage.getItem("unoliteSystem.ui.language");
	if (storedValue === "ar" || storedValue === "en") {
		return storedValue;
	}
	return "ar";
};

export const translate = (language: UiLanguage, key: string): string => {
	const entry = FLAT_TRANSLATIONS[key];
	if (!entry) {
		return key;
	}
	return entry[language] || entry.en || key;
};

export const normalizeErrorMessageKey = (message: string): string => {
	return resolveErrorMessage(message).key;
};

export const normalizeError = (language: UiLanguage, error: unknown): ErrorResolution & { message: string } => {
	const rawMessage = error instanceof Error ? error.message : `${error ?? ""}`;
	const resolved = resolveErrorMessage(rawMessage);
	const translated = translate(language, resolved.key);
	return {
		...resolved,
		type: resolved.type || "unexpected",
		message:
			translated === resolved.key
				? translate(language, "validation.operationFailedFriendly")
				: resolved.values
					? formatMessageWithValues(translated, resolved.values)
					: translated,
	};
};

export const localizeErrorMessage = (language: UiLanguage, message: string): string => {
	const resolved = resolveErrorMessage(message);
	const translated = translate(language, resolved.key);
	if (translated === resolved.key) {
		const normalizedMessage = toNormalizedRawError(message);
		if (normalizedMessage) {
			const withReasonTemplate = translate(language, "validation.operationFailedWithReason");
			if (withReasonTemplate !== "validation.operationFailedWithReason") {
				return formatMessageWithValues(withReasonTemplate, {
					reason: normalizedMessage,
				});
			}
		}
		return translate(language, "validation.operationFailedFriendly");
	}
	return resolved.values ? formatMessageWithValues(translated, resolved.values) : translated;
};

export const createTranslator =
	(language: UiLanguage) =>
	(key: string): string =>
		translate(language, key);
