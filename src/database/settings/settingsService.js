import { asNullableText, normalizeText, toNumber, toPlain } from "../utils.js";

export const getSettings = async (prisma) => {
	const settings = await prisma.appSetting.findUnique({ where: { id: 1 } });
	return toPlain(settings);
};

export const updateSettings = async (prisma, payload = {}, { logDomainAction }) => {
	const existing = await prisma.appSetting.findUnique({ where: { id: 1 } });
	const updated = await prisma.appSetting.update({
		where: { id: 1 },
		data: {
			shopName: payload.shopName !== undefined ? asNullableText(payload.shopName) : undefined,
			address: payload.address !== undefined ? asNullableText(payload.address) : undefined,
			phone: payload.phone !== undefined ? asNullableText(payload.phone) : undefined,
			email: payload.email !== undefined ? asNullableText(payload.email) : undefined,
			logoPath: payload.logoPath !== undefined ? asNullableText(payload.logoPath) : undefined,
			defaultTaxRate: payload.defaultTaxRate !== undefined ? toNumber(payload.defaultTaxRate, 0) : undefined,
			invoicePrefix: payload.invoicePrefix !== undefined ? normalizeText(payload.invoicePrefix || "INV") : undefined,
			invoiceNotesTemplate:
				payload.invoiceNotesTemplate !== undefined ? asNullableText(payload.invoiceNotesTemplate) : undefined,
			whatsappEnabled: payload.whatsappEnabled !== undefined ? Boolean(payload.whatsappEnabled) : undefined,
			whatsappAutoSendStatusUpdates:
				payload.whatsappAutoSendStatusUpdates !== undefined
					? Boolean(payload.whatsappAutoSendStatusUpdates)
					: undefined,
			whatsappSendOnlyOptedIn:
				payload.whatsappSendOnlyOptedIn !== undefined ? Boolean(payload.whatsappSendOnlyOptedIn) : undefined,
			whatsappDefaultCountryCode:
				payload.whatsappDefaultCountryCode !== undefined
					? asNullableText(payload.whatsappDefaultCountryCode)
					: undefined,
			whatsappPhoneNumberId:
				payload.whatsappPhoneNumberId !== undefined ? asNullableText(payload.whatsappPhoneNumberId) : undefined,
			whatsappAccessToken:
				payload.whatsappAccessToken !== undefined ? asNullableText(payload.whatsappAccessToken) : undefined,
			whatsappStatusTemplate:
				payload.whatsappStatusTemplate !== undefined ? asNullableText(payload.whatsappStatusTemplate) : undefined,
			firstLaunchCompleted:
				payload.firstLaunchCompleted !== undefined ? Boolean(payload.firstLaunchCompleted) : undefined,
		},
	});
	await logDomainAction(prisma, {
		action: "SETTINGS_CHANGED",
		module: "Settings",
		entityType: "app_setting",
		entityId: 1,
		entityLabel: "Application Settings",
		oldValue: toPlain(existing),
		newValue: toPlain(updated),
		details: "Application settings updated.",
		isSuspicious: true,
	});
	if (
		existing &&
		payload.defaultTaxRate !== undefined &&
		toNumber(existing.defaultTaxRate, 0) !== toNumber(updated.defaultTaxRate, 0)
	) {
		await logDomainAction(prisma, {
			action: "TAX_RATE_CHANGED",
			module: "Settings",
			entityType: "app_setting",
			entityId: 1,
			entityLabel: "Tax Rate",
			oldValue: { defaultTaxRate: toNumber(existing.defaultTaxRate, 0) },
			newValue: { defaultTaxRate: toNumber(updated.defaultTaxRate, 0) },
			details: "Default tax rate changed.",
			isSuspicious: true,
		});
	}
	return toPlain(updated);
};
