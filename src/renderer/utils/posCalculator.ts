export type CalculatorOperator = "+" | "−" | "×" | "÷";

export type PosCalculatorState = {
	display: string;
	expression: string;
	storedValue: number | null;
	pendingOperator: CalculatorOperator | null;
	waitingForOperand: boolean;
	hasError: boolean;
};

export type PosCalculatorAction =
	| { type: "digit"; digit: string }
	| { type: "decimal" }
	| { type: "operator"; operator: CalculatorOperator }
	| { type: "percent" }
	| { type: "backspace" }
	| { type: "equals" }
	| { type: "clear" };

export const INITIAL_POS_CALCULATOR_STATE: PosCalculatorState = {
	display: "0",
	expression: "",
	storedValue: null,
	pendingOperator: null,
	waitingForOperand: false,
	hasError: false,
};

const MAX_INPUT_DIGITS = 15;
const RESULT_PRECISION = 12;

const toStableNumber = (value: number): number | null => {
	if (!Number.isFinite(value)) {
		return null;
	}
	return Number(value.toPrecision(RESULT_PRECISION));
};

const applyOperator = (left: number, right: number, operator: CalculatorOperator): number | null => {
	if (operator === "+") {
		return toStableNumber(left + right);
	}
	if (operator === "−") {
		return toStableNumber(left - right);
	}
	if (operator === "×") {
		return toStableNumber(left * right);
	}
	if (right === 0) {
		return null;
	}
	return toStableNumber(left / right);
};

const toRawDisplay = (value: number) => `${Object.is(value, -0) ? 0 : value}`;

const toErrorState = (expression: string): PosCalculatorState => ({
	...INITIAL_POS_CALCULATOR_STATE,
	expression,
	hasError: true,
});

export const posCalculatorReducer = (state: PosCalculatorState, action: PosCalculatorAction): PosCalculatorState => {
	if (action.type === "clear") {
		return { ...INITIAL_POS_CALCULATOR_STATE };
	}

	if (action.type === "digit") {
		const baseState = state.hasError ? INITIAL_POS_CALCULATOR_STATE : state;
		const digit = action.digit.replace(/\D/g, "").slice(0, 1);
		if (!digit) {
			return baseState;
		}
		if (baseState.waitingForOperand) {
			return {
				...baseState,
				display: digit,
				expression: baseState.pendingOperator ? baseState.expression : "",
				waitingForOperand: false,
			};
		}
		if (baseState.display.replace(/[-.]/g, "").length >= MAX_INPUT_DIGITS) {
			return baseState;
		}
		return {
			...baseState,
			display: baseState.display === "0" ? digit : `${baseState.display}${digit}`,
		};
	}

	if (action.type === "decimal") {
		const baseState = state.hasError ? INITIAL_POS_CALCULATOR_STATE : state;
		if (baseState.waitingForOperand) {
			return {
				...baseState,
				display: "0.",
				expression: baseState.pendingOperator ? baseState.expression : "",
				waitingForOperand: false,
			};
		}
		if (baseState.display.includes(".")) {
			return baseState;
		}
		return { ...baseState, display: `${baseState.display}.` };
	}

	if (action.type === "backspace") {
		if (state.hasError || state.waitingForOperand) {
			return state;
		}
		const nextDisplay = state.display.slice(0, -1);
		return {
			...state,
			display: nextDisplay && nextDisplay !== "-" ? nextDisplay : "0",
		};
	}

	if (action.type === "percent") {
		if (state.hasError || state.waitingForOperand) {
			return state;
		}
		const percentage = toStableNumber(Number(state.display) / 100);
		if (percentage === null) {
			return toErrorState(`${state.display}%`);
		}
		return { ...state, display: toRawDisplay(percentage) };
	}

	if (action.type === "operator") {
		const baseState = state.hasError ? INITIAL_POS_CALCULATOR_STATE : state;
		if (baseState.pendingOperator && baseState.storedValue !== null && baseState.waitingForOperand) {
			return {
				...baseState,
				pendingOperator: action.operator,
				expression: `${toRawDisplay(baseState.storedValue)} ${action.operator}`,
			};
		}

		const currentValue = Number(baseState.display);
		let nextStoredValue = currentValue;
		if (baseState.pendingOperator && baseState.storedValue !== null) {
			const result = applyOperator(baseState.storedValue, currentValue, baseState.pendingOperator);
			if (result === null) {
				return toErrorState(
					`${toRawDisplay(baseState.storedValue)} ${baseState.pendingOperator} ${toRawDisplay(currentValue)}`,
				);
			}
			nextStoredValue = result;
		}

		return {
			...baseState,
			display: toRawDisplay(nextStoredValue),
			expression: `${toRawDisplay(nextStoredValue)} ${action.operator}`,
			storedValue: nextStoredValue,
			pendingOperator: action.operator,
			waitingForOperand: true,
		};
	}

	if (state.hasError || !state.pendingOperator || state.storedValue === null) {
		return state;
	}
	const currentValue = Number(state.display);
	const result = applyOperator(state.storedValue, currentValue, state.pendingOperator);
	const expression = `${toRawDisplay(state.storedValue)} ${state.pendingOperator} ${toRawDisplay(currentValue)} =`;
	if (result === null) {
		return toErrorState(expression);
	}
	return {
		display: toRawDisplay(result),
		expression,
		storedValue: null,
		pendingOperator: null,
		waitingForOperand: true,
		hasError: false,
	};
};

export const formatCalculatorDisplay = (rawValue: string): string => {
	if (/e/i.test(rawValue)) {
		return rawValue;
	}
	const [integerPart, decimalPart] = rawValue.split(".");
	const sign = integerPart.startsWith("-") ? "-" : "";
	const digits = sign ? integerPart.slice(1) : integerPart;
	const groupedInteger = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
	return decimalPart === undefined ? `${sign}${groupedInteger}` : `${sign}${groupedInteger}.${decimalPart}`;
};
