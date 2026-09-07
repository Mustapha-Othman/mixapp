import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { app, safeStorage } from "electron";
import {
	buildDeviceFingerprint as buildCompositeDeviceFingerprint,
	calculateFingerprintMatch,
} from "./licensing/fingerprint.js";
import { createTrustedTimeService } from "./licensing/trustedTime.js";
import { createTrialState, evaluateTrial, mergeTrialStates, normalizeTrialState } from "./licensing/trial.js";

const LICENSE_STORE_VERSION = 1;
const LICENSE_FILE_NAME = "license-state.json";
const OFFLINE_CHALLENGE_TYPE = "UNOLITESYSTEM_OFFLINE_CHALLENGE";
const DEFAULT_ACTIVATION_ENDPOINT = "https://devmustapha.vercel.app/activate";
const TRIAL_STORE_VERSION = 1;

const normalizeText = (value) => `${value ?? ""}`.trim();

const normalizeArray = (value) =>
	Array.isArray(value) ? value.map((item) => normalizeText(item)).filter(Boolean) : [];

const normalizeComponentMap = (value) => {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return {};
	}
	return Object.entries(value).reduce((output, [key, component]) => {
		const normalizedKey = normalizeText(key);
		const hash =
			typeof component === "string"
				? normalizeText(component).toLowerCase()
				: normalizeText(component?.hash).toLowerCase();
		if (!normalizedKey || !hash) {
			return output;
		}
		output[normalizedKey] = {
			hash,
			weight: asPositiveInteger(component?.weight, 1),
			stable: component?.stable !== false,
		};
		return output;
	}, {});
};

const normalizeJsonForSignature = (value) => {
	if (Array.isArray(value)) {
		return value.map((item) => normalizeJsonForSignature(item));
	}
	if (value && typeof value === "object") {
		return Object.keys(value)
			.sort((a, b) => a.localeCompare(b))
			.reduce((output, key) => {
				output[key] = normalizeJsonForSignature(value[key]);
				return output;
			}, {});
	}
	return value;
};

const stableStringify = (value) => JSON.stringify(normalizeJsonForSignature(value));

const asIsoDate = (value) => {
	const raw = normalizeText(value);
	if (!raw) {
		return null;
	}
	const parsed = new Date(raw);
	if (Number.isNaN(parsed.getTime())) {
		return null;
	}
	return parsed.toISOString();
};

const asPositiveInteger = (value, fallback = 0) => {
	const parsed = Number.parseInt(`${value ?? ""}`, 10);
	if (!Number.isInteger(parsed) || parsed < 0) {
		return fallback;
	}
	return parsed;
};

const parseJson = (value) => {
	if (typeof value !== "string") {
		return null;
	}
	try {
		const parsed = JSON.parse(value);
		return parsed && typeof parsed === "object" ? parsed : null;
	} catch {
		return null;
	}
};

const readFileIfExists = async (filePath) => {
	if (!filePath) {
		return null;
	}
	try {
		return await fs.readFile(filePath, "utf8");
	} catch {
		return null;
	}
};

const resolvePublicKeyPem = async () => {
	if (!app.isPackaged) {
		const inlinePem = normalizeText(process.env.UNOLITESYSTEM_LICENSE_PUBLIC_KEY).replace(/\\n/g, "\n");
		if (inlinePem) {
			return inlinePem;
		}

		const base64Pem = normalizeText(process.env.UNOLITESYSTEM_LICENSE_PUBLIC_KEY_B64);
		if (base64Pem) {
			try {
				return Buffer.from(base64Pem, "base64").toString("utf8");
			} catch {
				return "";
			}
		}
	}

	const appPath = normalizeText(app.getAppPath());
	const resourcesPath = normalizeText(process.resourcesPath);
	const cwdPath = normalizeText(process.cwd());
	const toAbsoluteCandidates = (rawPath) => {
		const normalizedPath = normalizeText(rawPath);
		if (!normalizedPath) {
			return [];
		}
		if (path.isAbsolute(normalizedPath)) {
			return [normalizedPath];
		}
		return [cwdPath, resourcesPath, appPath].filter(Boolean).map((basePath) => path.resolve(basePath, normalizedPath));
	};

	const envPathCandidates = app.isPackaged
		? []
		: toAbsoluteCandidates(process.env.UNOLITESYSTEM_LICENSE_PUBLIC_KEY_PATH);
	const candidatePaths = [
		...envPathCandidates,
		path.join(appPath, "license", "public-key.pem"),
		path.join(appPath, "license", "keys", "public.pem"),
		...(app.isPackaged
			? []
			: [
					path.join(cwdPath, "license", "public-key.pem"),
					path.join(cwdPath, "license", "keys", "public.pem"),
					path.join(resourcesPath, "license", "public-key.pem"),
					path.join(resourcesPath, "license", "keys", "public.pem"),
				]),
	];

	for (const candidate of Array.from(new Set(candidatePaths.filter(Boolean)))) {
		const content = normalizeText(await readFileIfExists(candidate));
		if (content) {
			return content;
		}
	}

	return "";
};

const resolveActivationEndpoint = () => {
	if (app.isPackaged) {
		return DEFAULT_ACTIVATION_ENDPOINT;
	}
	const endpoint = normalizeText(process.env.UNOLITESYSTEM_LICENSE_ACTIVATION_ENDPOINT);
	return endpoint || DEFAULT_ACTIVATION_ENDPOINT;
};

const addDays = (dateIso, days) => {
	const parsed = new Date(dateIso);
	if (Number.isNaN(parsed.getTime())) {
		return null;
	}
	parsed.setUTCDate(parsed.getUTCDate() + days);
	return parsed.toISOString();
};

const daysBetween = (fromIso, toIso) => {
	const from = new Date(fromIso).getTime();
	const to = new Date(toIso).getTime();
	if (Number.isNaN(from) || Number.isNaN(to)) {
		return null;
	}
	return Math.ceil((to - from) / (24 * 60 * 60 * 1000));
};

const normalizePayload = (payload) => {
	if (!payload || typeof payload !== "object") {
		throw new Error("validation.licenseInvalid");
	}
	const version = asPositiveInteger(payload.version, 0);
	const expiresAt = asIsoDate(payload.expiresAt);
	const issuedAt = asIsoDate(payload.issuedAt) || new Date().toISOString();
	const notBefore = asIsoDate(payload.notBefore) || issuedAt;
	const deviceFingerprintHash = normalizeText(payload.deviceFingerprintHash).toLowerCase();
	const licenseId = normalizeText(payload.licenseId);
	const customerName = normalizeText(payload.customerName);
	const fingerprint = payload.fingerprint
		? {
				schema: normalizeText(payload.fingerprint.schema) || "unolitesystem-v2",
				threshold: asPositiveInteger(payload.fingerprint.threshold, 75),
				components: normalizeComponentMap(payload.fingerprint.components),
			}
		: null;

	if (
		version < 2 ||
		!licenseId ||
		!customerName ||
		!expiresAt ||
		!deviceFingerprintHash ||
		!fingerprint ||
		Object.keys(fingerprint.components).length < 1
	) {
		throw new Error("validation.licenseInvalid");
	}

	const gracePeriodDays = asPositiveInteger(payload.gracePeriodDays, 0);
	const allowedOfflineDays = asPositiveInteger(payload.allowedOfflineDays, 0);
	if (allowedOfflineDays < 1) {
		throw new Error("validation.licenseInvalid");
	}
	const maxDevices = Math.max(1, asPositiveInteger(payload.maxDevices, 1));
	const features = (() => {
		const normalized = normalizeFeatures(payload.features);
		return normalized.length > 0 ? normalized : ["core"];
	})();

	return {
		version,
		licenseId,
		customerName,
		customerEmail: normalizeText(payload.customerEmail) || null,
		issuedAt,
		notBefore,
		expiresAt,
		gracePeriodDays,
		allowedOfflineDays,
		maxDevices,
		features,
		deviceFingerprintHash,
		fingerprint,
		metadata: payload.metadata && typeof payload.metadata === "object" ? payload.metadata : {},
	};
};

const normalizeLicenseEnvelope = (envelopeInput) => {
	const envelope =
		typeof envelopeInput === "string"
			? parseJson(envelopeInput)
			: envelopeInput && typeof envelopeInput === "object"
				? envelopeInput
				: null;
	if (!envelope || typeof envelope !== "object") {
		throw new Error("validation.licenseInvalid");
	}
	const signature = normalizeText(envelope.signature);
	if (!signature) {
		throw new Error("validation.licenseInvalid");
	}
	return {
		payload: normalizePayload(envelope.payload),
		signature,
		keyId: normalizeText(envelope.keyId) || null,
	};
};

const verifyEnvelopeSignature = (envelope, publicKeyPem) => {
	const keyObject = crypto.createPublicKey(publicKeyPem);
	const signatureBuffer = Buffer.from(envelope.signature, "base64");
	const payloadBuffer = Buffer.from(stableStringify(envelope.payload), "utf8");
	const keyType = keyObject.asymmetricKeyType;
	const verifyAlgorithm = ["ed25519", "ed448"].includes(keyType) ? null : "sha256";
	return crypto.verify(verifyAlgorithm, payloadBuffer, keyObject, signatureBuffer);
};

const redactDeviceHash = (value) => {
	const normalized = normalizeText(value).toLowerCase();
	if (!normalized) {
		return "";
	}
	if (normalized.length <= 12) {
		return normalized;
	}
	return `${normalized.slice(0, 6)}...${normalized.slice(-6)}`;
};

const toPublicLicenseSummary = (payload) => ({
	licenseId: payload.licenseId,
	customerName: payload.customerName,
	customerEmail: payload.customerEmail,
	issuedAt: payload.issuedAt,
	notBefore: payload.notBefore,
	expiresAt: payload.expiresAt,
	gracePeriodDays: payload.gracePeriodDays,
	allowedOfflineDays: payload.allowedOfflineDays,
	maxDevices: payload.maxDevices,
	features: payload.features,
	deviceFingerprintHash: redactDeviceHash(payload.deviceFingerprintHash),
});

const toPublicTrialSummary = (trial) =>
	trial
		? {
				startedAt: trial.startedAt,
				expiresAt: trial.expiresAt,
				daysRemaining: trial.daysRemaining ?? null,
			}
		: null;

const normalizeFeatures = (featuresInput) => {
	const features = normalizeArray(featuresInput)
		.map((feature) => feature.toLowerCase())
		.filter(Boolean);
	return Array.from(new Set(features));
};

class LicenseManager {
	constructor() {
		this.publicKeyPem = "";
		this.activationEndpoint = resolveActivationEndpoint();
		this.status = {
			state: "UNLICENSED",
			appUsable: false,
			machineHash: "",
			machineLabel: "",
			license: null,
			trial: null,
			reasonKey: "validation.licenseActivationRequired",
			daysRemaining: null,
			graceEndsAt: null,
			checkedAt: new Date().toISOString(),
			activationEndpoint: this.activationEndpoint,
		};
		this.machine = null;
		this.storePath = "";
		this.trialPaths = [];
		this.currentEnvelope = null;
		this.trialState = null;
		this.lastSeenAt = null;
		this.networkTimeOffset = 0; // ms difference: network - local
		this.isSynced = false;
		this.trustedTime = createTrustedTimeService({ app, safeStorage });
		this.lastFingerprintMatch = null;
	}

	async initialize() {
		this.machine = await buildCompositeDeviceFingerprint();
		this.storePath = path.join(app.getPath("userData"), "security", LICENSE_FILE_NAME);
		this.trialPaths = [
			path.join(app.getPath("userData"), "security", "trial-state.json"),
			path.join(app.getPath("appData"), ".unolitesystem-security", "trial-state.json"),
		];
		this.publicKeyPem = await resolvePublicKeyPem();
		await this.trustedTime.initialize();
		await this.loadInstalledLicense();
		await this.loadTrialState();
		if (this.currentEnvelope) {
			await this.markPaidLicenseSeen();
		} else if (!this.trialState) {
			const nowIso = this.trustedTime.evaluate({
				networkTimeOffset: this.networkTimeOffset,
				isSynced: this.isSynced,
			}).nowIso;
			this.trialState = createTrialState({
				machineHash: this.machine?.compositeHash,
				startedAt: nowIso,
			});
			await this.persistTrialState();
		}

		// Baseline: If this is the first run and we have a license, establish the clock baseline
		if (!this.lastSeenAt && this.currentEnvelope) {
			this.lastSeenAt = new Date().toISOString();
			await this.persistState();
		}

		// Initial sync
		this.syncNetworkTime().catch(() => {});

		// Perform initial status refresh
		this.refreshStatus();

		// Schedule periodic sync (every 30 minutes)
		setInterval(() => this.syncNetworkTime().catch(() => {}), 30 * 60 * 1000);
	}

	async syncNetworkTime() {
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), 3500);
		try {
			const candidates = [];
			if (this.activationEndpoint) {
				try {
					const endpointUrl = new URL(this.activationEndpoint);
					candidates.push(`${endpointUrl.origin}/time`);
				} catch {
					// Ignore invalid optional endpoint.
				}
			}
			candidates.push("https://www.cloudflare.com", "https://www.google.com");

			for (const endpoint of candidates) {
				const response = await fetch(endpoint, {
					method: "HEAD",
					signal: controller.signal,
				});
				const dateStr = response.headers.get("date");
				if (!dateStr) {
					continue;
				}
				const networkTime = new Date(dateStr).getTime();
				if (Number.isNaN(networkTime)) {
					continue;
				}
				const localTime = Date.now();
				this.networkTimeOffset = networkTime - localTime;
				this.isSynced = true;
				this.refreshStatus();
				return;
			}
		} catch {
			// Sync failed (offline), we fall back to local system clock
		} finally {
			clearTimeout(timeout);
		}
	}

	isAppUsable() {
		return Boolean(this.status?.appUsable);
	}

	getPublicStatus() {
		this.refreshStatus();
		const enabledFeatures = this.getEnabledFeatures();
		return {
			...this.status,
			enabledFeatures,
			activationEndpoint: this.activationEndpoint,
			isTimeSynced: this.isSynced,
			fingerprintMatch: this.lastFingerprintMatch,
			trial: this.status.trial || null,
		};
	}

	getBlockingErrorKey() {
		this.refreshStatus();
		return this.status.reasonKey || "validation.licenseActivationRequired";
	}

	getEnabledFeatures() {
		if (this.status.state === "UNCONFIGURED" && !app.isPackaged) {
			return ["all"];
		}
		if (this.status.state === "TRIAL") {
			return ["core"];
		}
		if (!this.status.appUsable || !this.currentEnvelope?.payload) {
			return [];
		}
		const features = normalizeFeatures(this.currentEnvelope.payload.features);
		return features.length > 0 ? features : ["core"];
	}

	hasFeature(feature) {
		const requiredFeature = normalizeText(feature).toLowerCase();
		if (!requiredFeature) {
			return true;
		}
		const enabledFeatures = this.getEnabledFeatures();
		if (enabledFeatures.includes("all")) {
			return true;
		}
		return enabledFeatures.includes(requiredFeature);
	}

	assertFeatureAccess(requiredFeaturesInput = []) {
		const requiredFeatures = normalizeFeatures(requiredFeaturesInput);
		if (requiredFeatures.length < 1) {
			return;
		}
		if (!this.isAppUsable()) {
			throw new Error(this.getBlockingErrorKey());
		}
		if (this.status.state === "UNCONFIGURED" && !app.isPackaged) {
			return;
		}
		if (requiredFeatures.every((feature) => this.hasFeature(feature))) {
			return;
		}
		throw new Error("validation.licenseFeatureNotEnabled");
	}

	getCurrentFingerprintForLicense() {
		return {
			schema: "unolitesystem-v2",
			threshold: 75,
			hash: this.machine?.compositeHash || "",
			components: this.machine?.components || {},
		};
	}

	validateMachineBinding(payload) {
		const currentCompositeHash = normalizeText(this.machine?.compositeHash).toLowerCase();

		if (payload.fingerprint?.components) {
			const match = calculateFingerprintMatch(this.getCurrentFingerprintForLicense(), {
				...payload.fingerprint,
				hash: payload.deviceFingerprintHash,
			});
			this.lastFingerprintMatch = match;
			if (match.score >= match.threshold) {
				return true;
			}
			return false;
		}
		this.lastFingerprintMatch = {
			score: 0,
			threshold: 75,
			matchedKeys: [],
			missingKeys: currentCompositeHash ? ["fingerprint"] : ["currentFingerprint"],
		};
		return false;
	}

	getOfflineCheckInStatus(payload, nowTime, timeStatus) {
		const allowedOfflineDays = asPositiveInteger(payload.allowedOfflineDays, 0);
		if (allowedOfflineDays < 1 || this.isSynced) {
			return {
				ok: true,
				inGrace: false,
				dueAt: null,
				daysRemaining: null,
			};
		}
		const baselineIso =
			asIsoDate(timeStatus.lastServerTime) ||
			asIsoDate(payload.metadata?.lastServerTime) ||
			asIsoDate(payload.issuedAt);
		const dueAt = addDays(baselineIso, allowedOfflineDays);
		const dueTime = dueAt ? new Date(dueAt).getTime() : Number.NaN;
		if (!dueAt || Number.isNaN(dueTime)) {
			return {
				ok: true,
				inGrace: false,
				dueAt: null,
				daysRemaining: null,
			};
		}
		if (nowTime <= dueTime) {
			return {
				ok: true,
				inGrace: false,
				dueAt,
				daysRemaining: daysBetween(new Date(nowTime).toISOString(), dueAt),
			};
		}
		const graceDays = Math.max(3, asPositiveInteger(payload.gracePeriodDays, 0));
		const graceEndsAt = addDays(dueAt, graceDays);
		const graceEndsTime = graceEndsAt ? new Date(graceEndsAt).getTime() : Number.NaN;
		return {
			ok: graceEndsAt && !Number.isNaN(graceEndsTime) ? nowTime <= graceEndsTime : false,
			inGrace: graceEndsAt && !Number.isNaN(graceEndsTime) ? nowTime <= graceEndsTime : false,
			dueAt,
			graceEndsAt,
			daysRemaining:
				graceEndsAt && !Number.isNaN(graceEndsTime) ? daysBetween(new Date(nowTime).toISOString(), graceEndsAt) : null,
		};
	}

	refreshStatus() {
		const machineHash = this.machine?.compositeHash || "";
		const machineLabel = this.machine?.deviceLabel || "unknown-device";
		const timeStatus = this.trustedTime.evaluate({
			networkTimeOffset: this.networkTimeOffset,
			isSynced: this.isSynced,
		});
		const checkedAt = timeStatus.nowIso;
		const nowTime = new Date(checkedAt).getTime();

		const lastSeenTime = this.lastSeenAt ? new Date(this.lastSeenAt).getTime() : 0;
		if (timeStatus.rollbackDetected || (lastSeenTime > 0 && nowTime < lastSeenTime - 60 * 60 * 1000)) {
			this.status = {
				state: "INVALID",
				appUsable: false,
				machineHash,
				machineLabel,
				license: this.currentEnvelope ? toPublicLicenseSummary(this.currentEnvelope.payload) : null,
				reasonKey: "validation.licenseClockRollback",
				daysRemaining: null,
				graceEndsAt: null,
				checkedAt,
				activationEndpoint: this.activationEndpoint,
			};
			return this.status;
		}

		if (!this.publicKeyPem) {
			if (!app.isPackaged) {
				this.status = {
					state: "UNCONFIGURED",
					appUsable: true,
					machineHash,
					machineLabel,
					license: null,
					reasonKey: "validation.licensePublicKeyMissing",
					daysRemaining: null,
					graceEndsAt: null,
					checkedAt,
					activationEndpoint: this.activationEndpoint,
				};
				return this.status;
			}

			this.status = {
				state: "INVALID",
				appUsable: false,
				machineHash,
				machineLabel,
				license: null,
				reasonKey: "validation.licensePublicKeyMissing",
				daysRemaining: null,
				graceEndsAt: null,
				checkedAt,
				activationEndpoint: this.activationEndpoint,
			};
			return this.status;
		}

		if (!this.currentEnvelope) {
			if (this.trialState && !this.trialState.paidLicenseSeen) {
				this.status = this.getTrialStatus(timeStatus, checkedAt, machineHash, machineLabel);
				return this.status;
			}
			this.status = {
				state: "UNLICENSED",
				appUsable: false,
				machineHash,
				machineLabel,
				license: null,
				trial: null,
				reasonKey: "validation.licenseActivationRequired",
				daysRemaining: null,
				graceEndsAt: null,
				checkedAt,
				activationEndpoint: this.activationEndpoint,
			};
			return this.status;
		}

		const payload = this.currentEnvelope.payload;
		let signatureValid = false;
		try {
			signatureValid = verifyEnvelopeSignature(this.currentEnvelope, this.publicKeyPem);
		} catch {
			signatureValid = false;
		}
		if (!signatureValid) {
			this.status = {
				state: "INVALID",
				appUsable: false,
				machineHash,
				machineLabel,
				license: toPublicLicenseSummary(payload),
				reasonKey: "validation.licenseInvalid",
				daysRemaining: null,
				graceEndsAt: null,
				checkedAt,
				activationEndpoint: this.activationEndpoint,
			};
			return this.status;
		}

		if (!this.validateMachineBinding(payload)) {
			this.status = {
				state: "INVALID",
				appUsable: false,
				machineHash,
				machineLabel,
				license: toPublicLicenseSummary(payload),
				reasonKey: "validation.licenseMachineMismatch",
				daysRemaining: null,
				graceEndsAt: null,
				checkedAt,
				activationEndpoint: this.activationEndpoint,
			};
			return this.status;
		}

		const nowIso = checkedAt;
		const notBeforeTime = new Date(payload.notBefore).getTime();
		const expiresTime = new Date(payload.expiresAt).getTime();
		const gracePeriodDays = Math.max(0, asPositiveInteger(payload.gracePeriodDays, 0));
		const graceEndsAt = gracePeriodDays > 0 ? addDays(payload.expiresAt, gracePeriodDays) : null;

		if (Number.isNaN(notBeforeTime) || Number.isNaN(expiresTime)) {
			this.status = {
				state: "INVALID",
				appUsable: false,
				machineHash,
				machineLabel,
				license: toPublicLicenseSummary(payload),
				reasonKey: "validation.licenseInvalid",
				daysRemaining: null,
				graceEndsAt: null,
				checkedAt,
				activationEndpoint: this.activationEndpoint,
			};
			return this.status;
		}

		if (nowTime < notBeforeTime) {
			this.status = {
				state: "INVALID",
				appUsable: false,
				machineHash,
				machineLabel,
				license: toPublicLicenseSummary(payload),
				reasonKey: "validation.licenseNotYetValid",
				daysRemaining: null,
				graceEndsAt: null,
				checkedAt,
				activationEndpoint: this.activationEndpoint,
			};
			return this.status;
		}

		const offlineCheckIn = this.getOfflineCheckInStatus(payload, nowTime, timeStatus);
		if (!offlineCheckIn.ok) {
			this.status = {
				state: "INVALID",
				appUsable: false,
				machineHash,
				machineLabel,
				license: toPublicLicenseSummary(payload),
				reasonKey: "validation.licenseOfflineCheckInRequired",
				daysRemaining: null,
				graceEndsAt: offlineCheckIn.graceEndsAt || null,
				offlineCheckInDueAt: offlineCheckIn.dueAt,
				checkedAt,
				activationEndpoint: this.activationEndpoint,
			};
			return this.status;
		}
		if (offlineCheckIn.inGrace) {
			this.status = {
				state: "GRACE",
				appUsable: true,
				machineHash,
				machineLabel,
				license: toPublicLicenseSummary(payload),
				reasonKey: "validation.licenseOfflineCheckInRequired",
				daysRemaining: offlineCheckIn.daysRemaining,
				graceEndsAt: offlineCheckIn.graceEndsAt || null,
				offlineCheckInDueAt: offlineCheckIn.dueAt,
				checkedAt,
				activationEndpoint: this.activationEndpoint,
			};
			if (nowTime > lastSeenTime) {
				this.maybePersistLastSeen(checkedAt);
			}
			return this.status;
		}

		if (nowTime <= expiresTime) {
			if (nowTime > lastSeenTime) {
				this.maybePersistLastSeen(checkedAt);
			}
			this.status = {
				state: "ACTIVE",
				appUsable: true,
				machineHash,
				machineLabel,
				license: toPublicLicenseSummary(payload),
				reasonKey: "",
				daysRemaining: daysBetween(nowIso, payload.expiresAt),
				graceEndsAt,
				offlineCheckInDueAt: offlineCheckIn.dueAt,
				checkedAt,
				activationEndpoint: this.activationEndpoint,
			};
			return this.status;
		}

		const graceEndsTime = graceEndsAt ? new Date(graceEndsAt).getTime() : Number.NaN;
		if (graceEndsAt && !Number.isNaN(graceEndsTime) && nowTime <= graceEndsTime) {
			if (nowTime > lastSeenTime) {
				this.maybePersistLastSeen(checkedAt);
			}
			this.status = {
				state: "GRACE",
				appUsable: true,
				machineHash,
				machineLabel,
				license: toPublicLicenseSummary(payload),
				reasonKey: "validation.licenseExpired",
				daysRemaining: daysBetween(nowIso, graceEndsAt),
				graceEndsAt,
				offlineCheckInDueAt: offlineCheckIn.dueAt,
				checkedAt,
				activationEndpoint: this.activationEndpoint,
			};
			return this.status;
		}

		this.status = {
			state: "EXPIRED",
			appUsable: false,
			machineHash,
			machineLabel,
			license: toPublicLicenseSummary(payload),
			reasonKey: "validation.licenseExpired",
			daysRemaining: null,
			graceEndsAt,
			checkedAt,
			activationEndpoint: this.activationEndpoint,
		};

		// Update lastSeenAt if app is usable or was recently usable
		if (this.status.appUsable || this.status.state === "EXPIRED" || this.status.state === "GRACE") {
			if (nowTime > lastSeenTime) {
				this.maybePersistLastSeen(nowIso);
			}
		}

		return this.status;
	}

	encryptForStore(plainText) {
		if (safeStorage.isEncryptionAvailable()) {
			return {
				algorithm: "safeStorage",
				data: Buffer.from(safeStorage.encryptString(plainText)).toString("base64"),
			};
		}
		if (app.isPackaged) {
			throw new Error("validation.licenseSecureStorageUnavailable");
		}
		return {
			algorithm: "plain",
			data: Buffer.from(plainText, "utf8").toString("base64"),
		};
	}

	decryptFromStore(value) {
		if (!value || typeof value !== "object") {
			return "";
		}
		const algorithm = normalizeText(value.algorithm);
		const encodedData = normalizeText(value.data);
		if (!encodedData) {
			return "";
		}
		const rawBuffer = Buffer.from(encodedData, "base64");
		if (algorithm === "safeStorage") {
			try {
				if (!safeStorage.isEncryptionAvailable()) {
					return "";
				}
				return safeStorage.decryptString(rawBuffer);
			} catch {
				return "";
			}
		}
		if (algorithm === "plain") {
			if (app.isPackaged) {
				return "";
			}
			return rawBuffer.toString("utf8");
		}
		return "";
	}

	async loadInstalledLicense() {
		this.currentEnvelope = null;
		const content = await readFileIfExists(this.storePath);
		if (!content) {
			return;
		}
		const parsedStore = parseJson(content);
		if (!parsedStore || asPositiveInteger(parsedStore.version, 0) !== LICENSE_STORE_VERSION) {
			return;
		}

		const decryptedEnvelope = this.decryptFromStore(parsedStore.envelope);
		if (!decryptedEnvelope) {
			return;
		}
		try {
			this.currentEnvelope = normalizeLicenseEnvelope(decryptedEnvelope);
			this.lastSeenAt = asIsoDate(parsedStore.lastSeenAt);
		} catch {
			this.currentEnvelope = null;
		}
	}

	async loadTrialState() {
		this.trialState = null;
		const states = [];
		for (const trialPath of this.trialPaths) {
			const content = await readFileIfExists(trialPath);
			const parsed = parseJson(content);
			if (!parsed || asPositiveInteger(parsed.version, 0) !== TRIAL_STORE_VERSION) {
				continue;
			}
			const decrypted = this.decryptFromStore(parsed.state);
			const state = normalizeTrialState(parseJson(decrypted));
			if (state) {
				states.push(state);
			}
		}
		this.trialState = mergeTrialStates(states);
	}

	async persistTrialState() {
		if (!this.trialState || this.trialPaths.length < 1) {
			return;
		}
		const encrypted = this.encryptForStore(JSON.stringify(this.trialState));
		const serialized = JSON.stringify(
			{
				version: TRIAL_STORE_VERSION,
				state: encrypted,
				updatedAt: new Date().toISOString(),
			},
			null,
			2,
		);
		await Promise.all(
			this.trialPaths.map(async (trialPath) => {
				await fs.mkdir(path.dirname(trialPath), { recursive: true });
				await fs.writeFile(trialPath, serialized, "utf8");
			}),
		);
	}

	async markPaidLicenseSeen() {
		if (!this.trialState || this.trialState.paidLicenseSeen) {
			return;
		}
		this.trialState = { ...this.trialState, paidLicenseSeen: true };
		await this.persistTrialState();
	}

	getTrialStatus(timeStatus, checkedAt, machineHash, machineLabel) {
		const trialResult = evaluateTrial({
			state: this.trialState,
			machineHash,
			nowIso: checkedAt,
			rollbackDetected: timeStatus.rollbackDetected,
		});
		if (trialResult.appUsable && this.trialState && checkedAt > this.trialState.lastSeenAt) {
			this.trialState = { ...this.trialState, lastSeenAt: checkedAt };
			this.persistTrialState().catch(() => {});
		}
		return {
			state: trialResult.state,
			appUsable: trialResult.appUsable,
			machineHash,
			machineLabel,
			license: null,
			trial: toPublicTrialSummary(trialResult.trial),
			reasonKey: trialResult.reasonKey,
			daysRemaining: trialResult.daysRemaining ?? null,
			graceEndsAt: null,
			checkedAt,
			activationEndpoint: this.activationEndpoint,
		};
	}

	async persistState() {
		if (!this.currentEnvelope) {
			return;
		}
		await fs.mkdir(path.dirname(this.storePath), { recursive: true });
		const encrypted = this.encryptForStore(JSON.stringify(this.currentEnvelope));
		const data = {
			version: LICENSE_STORE_VERSION,
			envelope: encrypted,
			updatedAt: new Date().toISOString(),
			lastSeenAt: this.lastSeenAt || new Date().toISOString(),
		};
		await fs.writeFile(this.storePath, JSON.stringify(data, null, 2), "utf8");
	}

	maybePersistLastSeen(nowIso) {
		const nowTime = new Date(nowIso).getTime();
		const lastSeenTime = this.lastSeenAt ? new Date(this.lastSeenAt).getTime() : 0;

		// Persist every 5 minutes at most to avoid excessive disk I/O
		if (nowTime > lastSeenTime + 5 * 60 * 1000) {
			this.lastSeenAt = nowIso;
			this.persistState().catch(() => {
				// Fire and forget persistence
			});
		}
	}

	async persistLicenseEnvelope(envelope) {
		this.currentEnvelope = envelope;
		await this.persistState();
	}

	validateEnvelopeForCurrentMachine(envelope) {
		if (!this.publicKeyPem) {
			throw new Error("validation.licensePublicKeyMissing");
		}
		if (!verifyEnvelopeSignature(envelope, this.publicKeyPem)) {
			throw new Error("validation.licenseInvalid");
		}
		if (!this.validateMachineBinding(envelope.payload)) {
			throw new Error("validation.licenseMachineMismatch");
		}
		const expiresAt = asIsoDate(envelope.payload.expiresAt);
		if (!expiresAt) {
			throw new Error("validation.licenseInvalid");
		}
		const now = new Date(
			this.trustedTime.evaluate({
				networkTimeOffset: this.networkTimeOffset,
				isSynced: this.isSynced,
			}).nowIso,
		).getTime();
		if (new Date(expiresAt).getTime() < now) {
			const graceDays = Math.max(0, asPositiveInteger(envelope.payload.gracePeriodDays, 0));
			const graceEndsAt = graceDays > 0 ? addDays(expiresAt, graceDays) : null;
			if (!graceEndsAt || new Date(graceEndsAt).getTime() < now) {
				throw new Error("validation.licenseExpired");
			}
		}
	}

	async installLicenseEnvelope(envelopeInput) {
		const envelope = normalizeLicenseEnvelope(envelopeInput);
		this.validateEnvelopeForCurrentMachine(envelope);
		await this.persistLicenseEnvelope(envelope);
		await this.markPaidLicenseSeen();
		this.currentEnvelope = envelope;
		this.refreshStatus();
		return this.getPublicStatus();
	}

	buildChallenge(activationCode = "") {
		const trimmedCode = normalizeText(activationCode);
		const challenge = {
			type: OFFLINE_CHALLENGE_TYPE,
			version: 2,
			challengeId:
				typeof crypto.randomUUID === "function"
					? crypto.randomUUID()
					: `challenge-${Date.now()}-${Math.round(Math.random() * 1_000_000)}`,
			issuedAt: new Date().toISOString(),
			app: {
				name: app.getName(),
				version: app.getVersion(),
			},
			machine: {
				fingerprintHash: this.machine?.compositeHash || "",
				fingerprint: this.getCurrentFingerprintForLicense(),
				label: this.machine?.deviceLabel || "unknown-device",
				platform: this.machine?.platform || os.platform(),
				arch: this.machine?.arch || os.arch(),
				hostname: this.machine?.hostname || os.hostname(),
			},
		};
		if (trimmedCode) {
			challenge.activationCode = trimmedCode;
		}
		const shortHash = (this.machine?.compositeHash || "unknown").slice(0, 12);
		return {
			challenge,
			challengeText: `${JSON.stringify(challenge, null, 2)}\n`,
			suggestedFileName: `unoliteSystem-${shortHash}-challenge.json`,
		};
	}

	async importLicenseText(licenseText) {
		return this.installLicenseEnvelope(licenseText);
	}

	async activateOnline({ activationCode, endpoint = "", timeoutMs = 12000 } = {}) {
		const trimmedCode = normalizeText(activationCode);
		if (!trimmedCode) {
			throw new Error("validation.licenseActivationCodeRequired");
		}

		const activationEndpoint = normalizeText(endpoint) || this.activationEndpoint;
		if (!activationEndpoint) {
			throw new Error("validation.licenseServerNotConfigured");
		}

		const { challenge } = this.buildChallenge(trimmedCode);
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), Math.max(1000, timeoutMs));
		try {
			const response = await fetch(activationEndpoint, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					activationCode: trimmedCode,
					challenge,
				}),
				signal: controller.signal,
			});

			let body = null;
			try {
				body = await response.json();
			} catch {
				body = null;
			}

			if (!response.ok) {
				const serverMessage = normalizeText(body?.message || body?.error);
				if (serverMessage) {
					throw new Error(serverMessage);
				}
				throw new Error("validation.licenseActivationFailed");
			}

			const envelope = body?.licenseEnvelope || body?.license || body;
			return this.installLicenseEnvelope(envelope);
		} catch (error) {
			if (error instanceof Error) {
				if (error.name === "AbortError") {
					throw new Error("validation.licenseActivationServerError");
				}
				throw error;
			}
			throw new Error("validation.licenseActivationServerError");
		} finally {
			clearTimeout(timeout);
		}
	}

	async clearInstalledLicense() {
		this.currentEnvelope = null;
		try {
			await fs.unlink(this.storePath);
		} catch {
			// Best-effort clear only.
		}
		this.refreshStatus();
		return this.getPublicStatus();
	}
}

export const createLicenseManager = () => new LicenseManager();
