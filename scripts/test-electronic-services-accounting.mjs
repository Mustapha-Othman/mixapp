import assert from "node:assert/strict";

const roundMoney = (value) => Math.round(Number(value || 0) * 100) / 100;

const accountTransaction = ({
	amount,
	serviceFee,
	providerBalanceDirection = "decrease",
	cashDirection = "increase",
	withdrawalPolicy = "NET_AMOUNT",
}) => {
	const normalizedAmount = roundMoney(amount);
	const normalizedFee = roundMoney(serviceFee);
	const providerDelta =
		providerBalanceDirection === "increase"
			? normalizedAmount
			: providerBalanceDirection === "decrease"
				? -normalizedAmount
				: 0;
	const cashAmount =
		cashDirection === "increase"
			? roundMoney(normalizedAmount + normalizedFee)
			: cashDirection === "decrease"
				? withdrawalPolicy === "FULL_AMOUNT_PLUS_FEE"
					? roundMoney(-normalizedAmount + normalizedFee)
					: roundMoney(-(normalizedAmount - normalizedFee))
				: 0;
	return {
		cashAmount,
		providerDelta,
		profit: normalizedFee,
	};
};

const accountSettlement = ({ amount, type }) => {
	if (type === "recharge_balance") {
		return { cashImpact: -amount, providerDelta: amount, debtDelta: 0 };
	}
	if (type === "credit_increase") {
		return { cashImpact: 0, providerDelta: amount, debtDelta: amount };
	}
	if (type === "credit_payment") {
		return { cashImpact: -amount, providerDelta: 0, debtDelta: -amount };
	}
	throw new Error(`Unsupported settlement type ${type}`);
};

const cases = [
	{
		name: "mobile recharge 100 fee 3",
		actual: accountTransaction({ amount: 100, serviceFee: 3 }),
		expected: { cashAmount: 103, providerDelta: -100, profit: 3 },
	},
	{
		name: "internet bill 300 fee 4",
		actual: accountTransaction({ amount: 300, serviceFee: 4 }),
		expected: { cashAmount: 304, providerDelta: -300, profit: 4 },
	},
	{
		name: "Vodafone Cash transfer 1000 fee 10",
		actual: accountTransaction({ amount: 1000, serviceFee: 10 }),
		expected: { cashAmount: 1010, providerDelta: -1000, profit: 10 },
	},
	{
		name: "wallet withdrawal net policy 1000 fee 10",
		actual: accountTransaction({
			amount: 1000,
			serviceFee: 10,
			providerBalanceDirection: "increase",
			cashDirection: "decrease",
			withdrawalPolicy: "NET_AMOUNT",
		}),
		expected: { cashAmount: -990, providerDelta: 1000, profit: 10 },
	},
	{
		name: "wallet withdrawal full plus fee policy 1000 fee 10",
		actual: accountTransaction({
			amount: 1000,
			serviceFee: 10,
			providerBalanceDirection: "increase",
			cashDirection: "decrease",
			withdrawalPolicy: "FULL_AMOUNT_PLUS_FEE",
		}),
		expected: { cashAmount: -990, providerDelta: 1000, profit: 10 },
	},
	{
		name: "cash recharge provider balance 5000",
		actual: accountSettlement({ amount: 5000, type: "recharge_balance" }),
		expected: { cashImpact: -5000, providerDelta: 5000, debtDelta: 0 },
	},
	{
		name: "credit provider balance 5000",
		actual: accountSettlement({ amount: 5000, type: "credit_increase" }),
		expected: { cashImpact: 0, providerDelta: 5000, debtDelta: 5000 },
	},
	{
		name: "provider debt payment 2000",
		actual: accountSettlement({ amount: 2000, type: "credit_payment" }),
		expected: { cashImpact: -2000, providerDelta: 0, debtDelta: -2000 },
	},
];

for (const testCase of cases) {
	assert.deepEqual(testCase.actual, testCase.expected, testCase.name);
}

const original = accountTransaction({ amount: 100, serviceFee: 3 });
const reversal = {
	cashAmount: -original.cashAmount,
	providerDelta: -original.providerDelta,
	profit: -original.profit,
};
assert.deepEqual(reversal, {
	cashAmount: -103,
	providerDelta: 100,
	profit: -3,
});

console.log(`Electronic services accounting scenarios passed: ${cases.length + 1}`);
