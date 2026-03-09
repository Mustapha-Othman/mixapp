import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { AppSettings, Sale } from "../../types/database";

const asNumber = (value: number | string | null | undefined) => {
	const parsed = Number.parseFloat(`${value ?? ""}`);
	return Number.isFinite(parsed) ? parsed : 0;
};

const money = (value: number | string, currency = "EGP") =>
	new Intl.NumberFormat(currency === "EGP" ? "en-EG" : "en-US", {
		style: "currency",
		currency,
		maximumFractionDigits: 2,
	}).format(asNumber(value));

export const exportSaleReceiptPdf = (sale: Sale, settings: AppSettings) => {
	const doc = new jsPDF({
		unit: "mm",
		format: "a4",
	});

	doc.setFontSize(16);
	doc.text(settings.shopName || "PhoneFixPro", 14, 15);
	doc.setFontSize(10);
	doc.text(`Sale #: ${sale.saleNumber}`, 14, 22);
	doc.text(`Date: ${new Date(sale.paidAt).toLocaleString()}`, 14, 27);
	doc.text(`Customer: ${sale.customer?.name || "Walk-in"}`, 14, 32);
	doc.text(`Payment: ${sale.paymentMethod}`, 14, 37);

	autoTable(doc, {
		startY: 42,
		head: [["Item", "Qty", "Unit Price", "Total"]],
		body: (sale.items || []).map((item) => [
			item.inventoryItem?.name || `Item #${item.inventoryItemId}`,
			`${item.quantity}`,
			money(item.unitPrice),
			money(item.subtotal),
		]),
		theme: "grid",
		styles: {
			fontSize: 9,
		},
		headStyles: {
			fillColor: [26, 26, 31],
		},
	});

	const finalY = (doc as any).lastAutoTable?.finalY || 60;
	doc.text(`Subtotal: ${money(sale.totalAmount)}`, 14, finalY + 8);
	doc.text(`Discount: ${money(sale.discountAmount)}`, 14, finalY + 13);
	doc.setFontSize(12);
	doc.text(`Total: ${money(sale.finalAmount)}`, 14, finalY + 20);

	if (sale.notes) {
		doc.setFontSize(10);
		doc.text(`Notes: ${sale.notes}`, 14, finalY + 28);
	}

	doc.save(`${sale.saleNumber}.pdf`);
};
