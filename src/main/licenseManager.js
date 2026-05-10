import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { app, safeStorage } from "electron";

const LICENSE_STORE_VERSION = 1;
const LICENSE_FILE_NAME = "license-state.json";
const OFFLINE_CHALLENGE_TYPE = "UNOLITESYSTEM_OFFLINE_CHALLENGE";

const normalizeText = (value) => `${value ?? ""}`.trim();

const normalizeArray = (value) =>
	Array.isArray(value)
		? value.map((item) => normalizeText(item)).filter(Boolean)
		: [];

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

const stableStringify = (value) =>
	JSON.stringify(normalizeJsonForSignature(value));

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

const runCommand = (command, args = []) => {
	try {
		const result = spawnSync(command, args, {
			encoding: "utf8",
			windowsHide: true,
			timeout: 1500,
		});
		if (result.status !== 0) {
			return "";
		}
		return normalizeText(result.stdout);
	} catch {
		return "";
	}
};

const readPlatformMachineIdentifier = async () => {
	if (process.platform === "linux") {
		const linuxId =
			normalizeText(await readFileIfExists("/etc/machine-id")) ||
			normalizeText(await readFileIfExists("/var/lib/dbus/machine-id"));
		return linuxId;
	}
	if (process.platform === "darwin") {
		const output = runCommand("/usr/sbin/ioreg", [
			"-rd1",
			"-c",
			"IOPlatformExpertDevice",
		]);
		const match = output.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/i);
		return normalizeText(match?.[1]);
	}
	if (process.platform === "win32") {
		const output = runCommand("wmic", ["csproduct", "get", "uuid"]);
		const lines = output
			.split(/\r?\n/g)
			.map((line) => normalizeText(line))
			.filter(Boolean);
		if (lines.length > 1) {
			return lines[1];
		}
	}
	return "";
};

const getMacAddresses = () => {
	const interfaces = os.networkInterfaces();
	const macs = [];
	for (const entries of Object.values(interfaces)) {
		for (const details of entries || []) {
			const mac = normalizeText(details?.mac).toLowerCase();
			if (
				mac &&
				mac !== "00:00:00:00:00:00" &&
				!details?.internal &&
				/^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/.test(mac)
			) {
				macs.push(mac);
			}
		}
	}
	return Array.from(new Set(macs)).sort();
};

const buildDeviceFingerprint = async () => {
	const machineIdentifier = await readPlatformMachineIdentifier();
	const macAddresses = getMacAddresses();
	const fingerprintSource = [
		"UnoLiteSystem",
		os.platform(),
		os.arch(),
		machineIdentifier,
		os.hostname(),
		...macAddresses,
	]
		.filter((part) => normalizeText(part).length > 0)
		.join("|");

	const deviceHash = crypto
		.createHash("sha256")
		.update(fingerprintSource || `${os.platform()}|${os.arch()}|fallback`)
		.digest("hex");

	const labelParts = [
		normalizeText(os.hostname()),
		`${os.platform()}-${os.arch()}`,
	].filter(Boolean);
	const deviceLabel = labelParts.join(" ").trim() || "unknown-device";

	return {
		deviceHash,
		deviceLabel,
		platform: os.platform(),
		arch: os.arch(),
		hostname: normalizeText(os.hostname()) || "unknown",
	};
};

const resolvePublicKeyPem = async () => {
	const inlinePem = normalizeText(
		process.env.UNOLITESYSTEM_LICENSE_PUBLIC_KEY,
	).replace(/\\n/g, "\n");
	if (inlinePem) {
		return inlinePem;
	}

	const base64Pem = normalizeText(
		process.env.UNOLITESYSTEM_LICENSE_PUBLIC_KEY_B64,
	);
	if (base64Pem) {
		try {
			return Buffer.from(base64Pem, "base64").toString("utf8");
		} catch {
			return "";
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
		return [cwdPath, resourcesPath, appPath]
			.filter(Boolean)
			.map((basePath) => path.resolve(basePath, normalizedPath));
	};

	const envPathCandidates = toAbsoluteCandidates(
		process.env.UNOLITESYSTEM_LICENSE_PUBLIC_KEY_PATH,
	);
	const candidatePaths = [
		...envPathCandidates,
		path.join(appPath, "license", "public-key.pem"),
		path.join(appPath, "license", "keys", "public.pem"),
		path.join(cwdPath, "license", "public-key.pem"),
		path.join(cwdPath, "license", "keys", "public.pem"),
		path.join(resourcesPath, "license", "public-key.pem"),
		path.join(resourcesPath, "license", "keys", "public.pem"),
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
	const endpoint = normalizeText(
		process.env.UNOLITESYSTEM_LICENSE_ACTIVATION_ENDPOINT,
	);
	return endpoint || "";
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
	const expiresAt = asIsoDate(payload.expiresAt);
	const issuedAt = asIsoDate(payload.issuedAt) || new Date().toISOString();
	const notBefore = asIsoDate(payload.notBefore) || issuedAt;
	const deviceHash = normalizeText(payload.deviceHash).toLowerCase();
	const licenseId = normalizeText(payload.licenseId);
	const customerName = normalizeText(payload.customerName);

	if (!licenseId || !customerName || !expiresAt || !deviceHash) {
		throw new Error("validation.licenseInvalid");
	}

	const gracePeriodDays = asPositiveInteger(payload.gracePeriodDays, 0);
	const maxDevices = Math.max(1, asPositiveInteger(payload.maxDevices, 1));
	const features = (() => {
		const normalized = normalizeFeatures(payload.features);
		return normalized.length > 0 ? normalized : ["core"];
	})();

	return {
		version: asPositiveInteger(payload.version, 1),
		licenseId,
		customerName,
		customerEmail: normalizeText(payload.customerEmail) || null,
		issuedAt,
		notBefore,
		expiresAt,
		gracePeriodDays,
		maxDevices,
		features,
		deviceHash,
		metadata:
			payload.metadata && typeof payload.metadata === "object"
				? payload.metadata
				: {},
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
	const verifyAlgorithm = ["ed25519", "ed448"].includes(keyType)
		? null
		: "sha256";
	return crypto.verify(
		verifyAlgorithm,
		payloadBuffer,
		keyObject,
		signatureBuffer,
	);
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
	maxDevices: payload.maxDevices,
	features: payload.features,
	deviceHash: redactDeviceHash(payload.deviceHash),
});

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
			reasonKey: "validation.licenseActivationRequired",
			daysRemaining: null,
			graceEndsAt: null,
			checkedAt: new Date().toISOString(),
			activationEndpoint: this.activationEndpoint,
		};
		this.machine = null;
		this.storePath = "";
		this.currentEnvelope = null;
		this.lastSeenAt = null;
		this.networkTimeOffset = 0; // ms difference: network - local
		this.isSynced = false;
	}

	async initialize() {
		this.machine = await buildDeviceFingerprint();
		this.storePath = path.join(
			app.getPath("userData"),
			"security",
			LICENSE_FILE_NAME,
		);
		this.publicKeyPem = await resolvePublicKeyPem();
		await this.loadInstalledLicense();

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
			// HEAD request to a trusted server to get Date header
			// google.com and cloudflare.com are reliable cross-region sources
			const response = await fetch("https://google.com", {
				method: "HEAD",
				signal: controller.signal,
			});
			const dateStr = response.headers.get("date");
			if (dateStr) {
				const networkTime = new Date(dateStr).getTime();
				const localTime = Date.now();
				this.networkTimeOffset = networkTime - localTime;
				this.isSynced = true;
				// After sync, refresh status to apply the corrected time
				this.refreshStatus();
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

	refreshStatus() {
		const machineHash = this.machine?.deviceHash || "";
		const machineLabel = this.machine?.deviceLabel || "unknown-device";
		const checkedAt = new Date(
			Date.now() + this.networkTimeOffset,
		).toISOString();
		const nowTime = new Date(checkedAt).getTime();

		// Enforce rollback checks only after network time is successfully synced.
		// This keeps active licenses usable while the device is offline.
		const shouldEnforceClockRollback = this.isSynced;

		const lastSeenTime = this.lastSeenAt
			? new Date(this.lastSeenAt).getTime()
			: 0;
		if (
			shouldEnforceClockRollback &&
			lastSeenTime > 0 &&
			nowTime < lastSeenTime - 60 * 60 * 1000
		) {
			this.status = {
				state: "INVALID",
				appUsable: false,
				machineHash,
				machineLabel,
				license: this.currentEnvelope
					? toPublicLicenseSummary(this.currentEnvelope.payload)
					: null,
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
			this.status = {
				state: "UNLICENSED",
				appUsable: false,
				machineHash,
				machineLabel,
				license: null,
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
			signatureValid = verifyEnvelopeSignature(
				this.currentEnvelope,
				this.publicKeyPem,
			);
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

		if (normalizeText(payload.deviceHash).toLowerCase() !== machineHash) {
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
		const gracePeriodDays = Math.max(
			0,
			asPositiveInteger(payload.gracePeriodDays, 0),
		);
		const graceEndsAt =
			gracePeriodDays > 0 ? addDays(payload.expiresAt, gracePeriodDays) : null;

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

		if (nowTime <= expiresTime) {
			this.status = {
				state: "ACTIVE",
				appUsable: true,
				machineHash,
				machineLabel,
				license: toPublicLicenseSummary(payload),
				reasonKey: "",
				daysRemaining: daysBetween(nowIso, payload.expiresAt),
				graceEndsAt,
				checkedAt,
				activationEndpoint: this.activationEndpoint,
			};
			return this.status;
		}

		const graceEndsTime = graceEndsAt
			? new Date(graceEndsAt).getTime()
			: Number.NaN;
		if (
			graceEndsAt &&
			!Number.isNaN(graceEndsTime) &&
			nowTime <= graceEndsTime
		) {
			this.status = {
				state: "GRACE",
				appUsable: true,
				machineHash,
				machineLabel,
				license: toPublicLicenseSummary(payload),
				reasonKey: "validation.licenseExpired",
				daysRemaining: daysBetween(nowIso, graceEndsAt),
				graceEndsAt,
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
		if (
			this.status.appUsable ||
			this.status.state === "EXPIRED" ||
			this.status.state === "GRACE"
		) {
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
				data: Buffer.from(safeStorage.encryptString(plainText)).toString(
					"base64",
				),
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
		if (
			!parsedStore ||
			asPositiveInteger(parsedStore.version, 0) !== LICENSE_STORE_VERSION
		) {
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

	async persistState() {
		if (!this.currentEnvelope) {
			return;
		}
		await fs.mkdir(path.dirname(this.storePath), { recursive: true });
		const encrypted = this.encryptForStore(
			JSON.stringify(this.currentEnvelope),
		);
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
		const lastSeenTime = this.lastSeenAt
			? new Date(this.lastSeenAt).getTime()
			: 0;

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
		const currentMachineHash = normalizeText(
			this.machine?.deviceHash,
		).toLowerCase();
		if (
			normalizeText(envelope.payload.deviceHash).toLowerCase() !==
			currentMachineHash
		) {
			throw new Error("validation.licenseMachineMismatch");
		}
		const expiresAt = asIsoDate(envelope.payload.expiresAt);
		if (!expiresAt) {
			throw new Error("validation.licenseInvalid");
		}
		const now = Date.now();
		if (new Date(expiresAt).getTime() < now) {
			const graceDays = Math.max(
				0,
				asPositiveInteger(envelope.payload.gracePeriodDays, 0),
			);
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
		this.currentEnvelope = envelope;
		this.refreshStatus();
		return this.getPublicStatus();
	}

	buildChallenge(activationCode = "") {
		const trimmedCode = normalizeText(activationCode);
		const challenge = {
			type: OFFLINE_CHALLENGE_TYPE,
			version: 1,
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
				hash: this.machine?.deviceHash || "",
				label: this.machine?.deviceLabel || "unknown-device",
				platform: this.machine?.platform || os.platform(),
				arch: this.machine?.arch || os.arch(),
				hostname: this.machine?.hostname || os.hostname(),
			},
		};
		if (trimmedCode) {
			challenge.activationCode = trimmedCode;
		}
		const shortHash = (this.machine?.deviceHash || "unknown").slice(0, 12);
		return {
			challenge,
			challengeText: `${JSON.stringify(challenge, null, 2)}\n`,
			suggestedFileName: `unoliteSystem-${shortHash}-challenge.json`,
		};
	}

	async importLicenseText(licenseText) {
		return this.installLicenseEnvelope(licenseText);
	}

	async activateOnline({
		activationCode,
		endpoint = "",
		timeoutMs = 12000,
	} = {}) {
		const trimmedCode = normalizeText(activationCode);
		if (!trimmedCode) {
			throw new Error("validation.licenseActivationCodeRequired");
		}

		const activationEndpoint =
			normalizeText(endpoint) || this.activationEndpoint;
		if (!activationEndpoint) {
			throw new Error("validation.licenseServerNotConfigured");
		}

		const { challenge } = this.buildChallenge(trimmedCode);
		const controller = new AbortController();
		const timeout = setTimeout(
			() => controller.abort(),
			Math.max(1000, timeoutMs),
		);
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
