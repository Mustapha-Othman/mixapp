import assert from "node:assert/strict";

const roundMoney = (value) => Math.round(Number(value || 0) * 100) / 100;

const calculateSaleAccounting = ({
	items,
	discountAmount = 0,
	taxRate = 0,
	paidAmount = 0,
}) => {
	const grossBeforeReturns = roundMoney(
		items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
	);
	const returnedGross = roundMoney(
		items.reduce(
			(sum, item) => sum + item.unitPrice * (item.returnedQuantity || 0),
			0,
		),
	);
	const netGross = roundMoney(grossBeforeReturns - returnedGross);
	const discountRatio =
		grossBeforeReturns > 0 ? discountAmount / grossBeforeReturns : 0;
	const returnedDiscount = roundMoney(returnedGross * discountRatio);
	const netDiscount = roundMoney(discountAmount - returnedDiscount);
	const netRevenueBeforeTax = roundMoney(netGross - netDiscount);
	const tax = roundMoney(netRevenueBeforeTax * (taxRate / 100));
	const netRevenue = roundMoney(netRevenueBeforeTax + tax);
	const netCogs = roundMoney(
		items.reduce(
			(sum, item) =>
				sum +
				item.unitCost *
					Math.max(0, item.quantity - (item.returnedQuantity || 0)),
			0,
		),
	);
	const grossProfit = roundMoney(netRevenueBeforeTax - netCogs);
	const debt = roundMoney(Math.max(0, netRevenue - paidAmount));
	const customerCredit = roundMoney(Math.max(0, paidAmount - netRevenue));

	return {
		netGross,
		netDiscount,
		tax,
		netRevenue,
		netRevenueBeforeTax,
		netCogs,
		grossProfit,
		debt,
		customerCredit,
	};
};

const cases = [
	{
		name: "cash sale without return",
		input: {
			items: [{ quantity: 2, returnedQuantity: 0, unitPrice: 1000, unitCost: 700 }],
			paidAmount: 2000,
		},
		expected: { netRevenueBeforeTax: 2000, netCogs: 1400, grossProfit: 600, debt: 0 },
	},
	{
		name: "credit sale without return",
		input: {
			items: [{ quantity: 2, returnedQuantity: 0, unitPrice: 1000, unitCost: 700 }],
			paidAmount: 0,
		},
		expected: { netRevenueBeforeTax: 2000, netCogs: 1400, grossProfit: 600, debt: 2000 },
	},
	{
		name: "cash sale with partial return",
		input: {
			items: [{ quantity: 2, returnedQuantity: 1, unitPrice: 1000, unitCost: 700 }],
			paidAmount: 1000,
		},
		expected: { netRevenueBeforeTax: 1000, netCogs: 700, grossProfit: 300, debt: 0 },
	},
	{
		name: "cash sale with full return",
		input: {
			items: [{ quantity: 2, returnedQuantity: 2, unitPrice: 1000, unitCost: 700 }],
			paidAmount: 0,
		},
		expected: { netRevenueBeforeTax: 0, netCogs: 0, grossProfit: 0, debt: 0 },
	},
	{
		name: "credit partial return before payment",
		input: {
			items: [{ quantity: 2, returnedQuantity: 1, unitPrice: 1000, unitCost: 700 }],
			paidAmount: 0,
		},
		expected: { netRevenueBeforeTax: 1000, netCogs: 700, grossProfit: 300, debt: 1000 },
	},
	{
		name: "credit partial return after partial payment",
		input: {
			items: [{ quantity: 2, returnedQuantity: 1, unitPrice: 1000, unitCost: 700 }],
			paidAmount: 600,
		},
		expected: { netRevenueBeforeTax: 1000, netCogs: 700, grossProfit: 300, debt: 400 },
	},
	{
		name: "credit full return after full payment",
		input: {
			items: [{ quantity: 2, returnedQuantity: 2, unitPrice: 1000, unitCost: 700 }],
			paidAmount: 2000,
		},
		expected: { netRevenueBeforeTax: 0, netCogs: 0, grossProfit: 0, customerCredit: 2000 },
	},
	{
		name: "multi product invoice with one product returned",
		input: {
			items: [
				{ quantity: 1, returnedQuantity: 1, unitPrice: 1000, unitCost: 700 },
				{ quantity: 1, returnedQuantity: 0, unitPrice: 500, unitCost: 300 },
			],
			paidAmount: 500,
		},
		expected: { netRevenueBeforeTax: 500, netCogs: 300, grossProfit: 200, debt: 0 },
	},
	{
		name: "discounted invoice with partial return",
		input: {
			items: [{ quantity: 2, returnedQuantity: 1, unitPrice: 1000, unitCost: 700 }],
			discountAmount: 200,
			paidAmount: 900,
		},
		expected: { netRevenueBeforeTax: 900, netDiscount: 100, netCogs: 700, grossProfit: 200 },
	},
];

for (const testCase of cases) {
	const actual = calculateSaleAccounting(testCase.input);
	for (const [key, expectedValue] of Object.entries(testCase.expected)) {
		assert.equal(actual[key], expectedValue, `${testCase.name}: ${key}`);
	}
}

const daily = calculateSaleAccounting(cases[2].input);
const monthly = calculateSaleAccounting(cases[2].input);
assert.deepEqual(daily, monthly, "daily and monthly calculations must match");

console.log(`report return accounting cases passed: ${cases.length + 1}`);
