const DAY_MS = 24 * 60 * 60 * 1000;

const normalizeText = (value) => `${value ?? ""}`.trim();

const asIsoDate = (value) => {
	const raw = normalizeText(value);
	const parsed = new Date(raw);
	return raw && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : null;
};

const addDays = (isoDate, days) => {
	const parsed = new Date(isoDate);
	if (Number.isNaN(parsed.getTime())) {
		return null;
	}
	parsed.setTime(parsed.getTime() + days * DAY_MS);
	return parsed.toISOString();
};

const daysRemaining = (fromIso, toIso) => {
	const from = new Date(fromIso).getTime();
	const to = new Date(toIso).getTime();
	if (Number.isNaN(from) || Number.isNaN(to)) {
		return null;
	}
	return Math.max(0, Math.ceil((to - from) / DAY_MS));
};

export const TRIAL_DURATION_DAYS = 30;

export const createTrialState = ({ machineHash, startedAt, durationDays = TRIAL_DURATION_DAYS }) => {
	const normalizedMachineHash = normalizeText(machineHash).toLowerCase();
	const normalizedStartedAt = asIsoDate(startedAt);
	const expiresAt = normalizedStartedAt ? addDays(normalizedStartedAt, durationDays) : null;
	if (!normalizedMachineHash || !normalizedStartedAt || !expiresAt) {
		throw new Error("validation.licenseTrialStateInvalid");
	}
	return {
		version: 1,
		machineHash: normalizedMachineHash,
		startedAt: normalizedStartedAt,
		expiresAt,
		lastSeenAt: normalizedStartedAt,
		paidLicenseSeen: false,
	};
};

export const normalizeTrialState = (value) => {
	if (!value || typeof value !== "object") {
		return null;
	}
	const machineHash = normalizeText(value.machineHash).toLowerCase();
	const startedAt = asIsoDate(value.startedAt);
	const expiresAt = asIsoDate(value.expiresAt);
	const lastSeenAt = asIsoDate(value.lastSeenAt) || startedAt;
	if (Number(value.version) !== 1 || !machineHash || !startedAt || !expiresAt || !lastSeenAt) {
		return null;
	}
	return {
		version: 1,
		machineHash,
		startedAt,
		expiresAt,
		lastSeenAt,
		paidLicenseSeen: value.paidLicenseSeen === true,
	};
};

export const mergeTrialStates = (states) => {
	const validStates = states.map(normalizeTrialState).filter(Boolean);
	if (validStates.length === 0) {
		return null;
	}
	const reference = validStates[0];
	return {
		...reference,
		startedAt: validStates.reduce(
			(earliest, state) => (state.startedAt < earliest ? state.startedAt : earliest),
			reference.startedAt,
		),
		expiresAt: validStates.reduce(
			(earliest, state) => (state.expiresAt < earliest ? state.expiresAt : earliest),
			reference.expiresAt,
		),
		lastSeenAt: validStates.reduce(
			(latest, state) => (state.lastSeenAt > latest ? state.lastSeenAt : latest),
			reference.lastSeenAt,
		),
		paidLicenseSeen: validStates.some((state) => state.paidLicenseSeen),
	};
};

export const evaluateTrial = ({ state, machineHash, nowIso, rollbackDetected = false }) => {
	const normalized = normalizeTrialState(state);
	const normalizedMachineHash = normalizeText(machineHash).toLowerCase();
	const checkedAt = asIsoDate(nowIso);
	if (!normalized || !normalizedMachineHash || !checkedAt) {
		return { state: "INVALID", appUsable: false, reasonKey: "validation.licenseTrialStateInvalid" };
	}
	if (rollbackDetected || checkedAt < normalized.lastSeenAt) {
		return { state: "INVALID", appUsable: false, reasonKey: "validation.licenseClockRollback" };
	}
	if (normalized.machineHash !== normalizedMachineHash) {
		return { state: "INVALID", appUsable: false, reasonKey: "validation.licenseMachineMismatch" };
	}
	const active = checkedAt <= normalized.expiresAt;
	return {
		state: active ? "TRIAL" : "EXPIRED",
		appUsable: active,
		reasonKey: active ? "" : "validation.licenseTrialExpired",
		daysRemaining: active ? daysRemaining(checkedAt, normalized.expiresAt) : null,
		trial: {
			startedAt: normalized.startedAt,
			expiresAt: normalized.expiresAt,
			daysRemaining: active ? daysRemaining(checkedAt, normalized.expiresAt) : null,
		},
	};
};
