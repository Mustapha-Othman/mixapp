import assert from "node:assert/strict";
import test from "node:test";
import { createTrialState, evaluateTrial, mergeTrialStates, TRIAL_DURATION_DAYS } from "../src/main/licensing/trial.js";

const machineHash = "machine-a";
const startedAt = "2026-08-24T10:00:00.000Z";

test("creates a 30-day trial from first launch", () => {
	const state = createTrialState({ machineHash, startedAt });
	assert.equal(TRIAL_DURATION_DAYS, 30);
	assert.equal(state.expiresAt, "2026-09-23T10:00:00.000Z");
	const status = evaluateTrial({ state, machineHash, nowIso: startedAt });
	assert.equal(status.state, "TRIAL");
	assert.equal(status.appUsable, true);
	assert.equal(status.daysRemaining, 30);
});

test("expires exactly after the trial window", () => {
	const state = createTrialState({ machineHash, startedAt });
	const status = evaluateTrial({
		state,
		machineHash,
		nowIso: "2026-09-23T10:00:00.001Z",
	});
	assert.equal(status.state, "EXPIRED");
	assert.equal(status.appUsable, false);
	assert.equal(status.reasonKey, "validation.licenseTrialExpired");
});

test("rejects clock rollback and another machine", () => {
	const state = createTrialState({ machineHash, startedAt });
	assert.equal(
		evaluateTrial({ state, machineHash, nowIso: "2026-08-23T10:00:00.000Z" }).reasonKey,
		"validation.licenseClockRollback",
	);
	assert.equal(
		evaluateTrial({ state, machineHash: "machine-b", nowIso: startedAt }).reasonKey,
		"validation.licenseMachineMismatch",
	);
});

test("merges redundant copies using the strictest expiry and paid tombstone", () => {
	const first = createTrialState({ machineHash, startedAt });
	const later = createTrialState({ machineHash, startedAt: "2026-08-25T10:00:00.000Z" });
	const merged = mergeTrialStates([{ ...first, paidLicenseSeen: true }, later]);
	assert.equal(merged.startedAt, first.startedAt);
	assert.equal(merged.expiresAt, first.expiresAt);
	assert.equal(merged.paidLicenseSeen, true);
});
