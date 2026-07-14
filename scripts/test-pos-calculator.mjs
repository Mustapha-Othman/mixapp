import assert from "node:assert/strict";
import {
	formatCalculatorDisplay,
	INITIAL_POS_CALCULATOR_STATE,
	posCalculatorReducer,
} from "../src/renderer/utils/posCalculator.ts";

const run = (...actions) => actions.reduce(posCalculatorReducer, { ...INITIAL_POS_CALCULATOR_STATE });
const digit = (value) => ({ type: "digit", digit: value });
const operator = (value) => ({ type: "operator", operator: value });

const multiplication = run(digit("1"), digit("2"), digit("5"), digit("0"), operator("×"), digit("3"), {
	type: "equals",
});
assert.equal(multiplication.display, "3750");
assert.equal(multiplication.expression, "1250 × 3 =");
assert.equal(formatCalculatorDisplay(multiplication.display), "3,750");

const decimal = run(
	digit("1"),
	digit("0"),
	{ type: "decimal" },
	digit("5"),
	operator("+"),
	digit("2"),
	{ type: "decimal" },
	digit("2"),
	digit("5"),
	{ type: "equals" },
);
assert.equal(decimal.display, "12.75");

const percentage = run(digit("5"), digit("0"), { type: "percent" });
assert.equal(percentage.display, "0.5");

const divisionByZero = run(digit("8"), operator("÷"), digit("0"), { type: "equals" });
assert.equal(divisionByZero.hasError, true);

const resetAfterResult = posCalculatorReducer(multiplication, digit("4"));
assert.equal(resetAfterResult.display, "4");
assert.equal(resetAfterResult.expression, "");

const backspace = run(digit("9"), digit("8"), { type: "backspace" });
assert.equal(backspace.display, "9");

console.log("POS calculator regression checks passed.");
