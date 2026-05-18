import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";

const STATE_VERSION = 1;
const CLOCK_ROLLBACK_TOLERANCE_MS = 60 * 60 * 1000;
const PERSIST_INTERVAL_MS = 5 * 60 * 1000;

const normalizeText = (value) => `${value ?? ""}`.trim();

const parseJson = (value) => {
	try {
		const parsed = JSON.parse(value);
		return parsed && typeof parsed === "object" ? parsed : null;
	} catch {
		return null;
	}
};

const asIsoDate = (value) => {
	const raw = normalizeText(value);
	const parsed = new Date(raw);
	if (!raw || Number.isNaN(parsed.getTime())) {
		return null;
	}
	return parsed.toISOString();
};

const stableStringify = (value) => {
	if (Array.isArray(value)) {
		return `[${value.map((item) => stableStringify(item)).join(",")}]`;
	}
	if (value && typeof value === "object") {
		return `{${Object.keys(value)
			.sort((a, b) => a.localeCompare(b))
			.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
			.join(",")}}`;
	}
	return JSON.stringify(value);
};

const readFileIfExists = async (filePath) => {
	try {
		return await fs.readFile(filePath, "utf8");
	} catch {
		return "";
	}
};

const writeJsonFile = async (filePath, value) => {
	await fs.mkdir(path.dirname(filePath), { recursive: true });
	await fs.writeFile(filePath, JSON.stringify(value, null, 2), "utf8");
};

class TrustedTimeService {
	constructor({ app, safeStorage }) {
		this.app = app;
		this.safeStorage = safeStorage;
		this.state = null;
		this.secret = "";
		this.paths = [];
		this.keyPath = "";
		this.lastPersistedAt = 0;
	}

	async initialize() {
		const userDataPath = this.app.getPath("userData");
		this.paths = [
			path.join(userDataPath, "security", "license-time-state.json"),
			path.join(userDataPath, "license-time-state.backup.json"),
		];
		this.keyPath = path.join(userDataPath, "security", "license-time-key.json");
		this.secret = await this.loadOrCreateSecret();
		this.state = await this.loadBestState();
		if (!this.state) {
			const nowIso = new Date().toISOString();
			this.state = {
				version: STATE_VERSION,
				lastTrustedTime: nowIso,
				lastServerTime: null,
				lastWallClockSeen: nowIso,
				lastMonotonicMs: Math.round(performance.now()),
				lastTimeSource: "local-init",
				rollbackCount: 0,
				updatedAt: nowIso,
			};
			await this.persist(true);
		}
	}

	encryptSecret(secret) {
		if (this.safeStorage.isEncryptionAvailable()) {
			return {
				algorithm: "safeStorage",
				data: Buffer.from(this.safeStorage.encryptString(secret)).toString(
					"base64",
				),
			};
		}
		if (this.app.isPackaged) {
			throw new Error("validation.licenseSecureStorageUnavailable");
		}
		return {
			algorithm: "plain",
			data: Buffer.from(secret, "utf8").toString("base64"),
		};
	}

	decryptSecret(payload) {
		if (!payload || typeof payload !== "object") {
			return "";
		}
		const data = normalizeText(payload.data);
		const algorithm = normalizeText(payload.algorithm);
		if (!data) {
			return "";
		}
		const buffer = Buffer.from(data, "base64");
		if (algorithm === "safeStorage") {
			try {
				if (!this.safeStorage.isEncryptionAvailable()) {
					return "";
				}
				return this.safeStorage.decryptString(buffer);
			} catch {
				return "";
			}
		}
		if (algorithm === "plain" && !this.app.isPackaged) {
			return buffer.toString("utf8");
		}
		return "";
	}

	async loadOrCreateSecret() {
		const content = await readFileIfExists(this.keyPath);
		const parsed = parseJson(content);
		const existing = this.decryptSecret(parsed?.secret);
		if (existing) {
			return existing;
		}
		const secret = crypto.randomBytes(32).toString("base64");
		await writeJsonFile(this.keyPath, {
			version: 1,
			secret: this.encryptSecret(secret),
			createdAt: new Date().toISOString(),
		});
		return secret;
	}

	signState(state) {
		const unsigned = { ...state };
		delete unsigned.signature;
		return crypto
			.createHmac("sha256", this.secret)
			.update(stableStringify(unsigned))
			.digest("hex");
	}

	isValidState(candidate) {
		if (!candidate || typeof candidate !== "object") {
			return false;
		}
		if (Number(candidate.version) !== STATE_VERSION) {
			return false;
		}
		if (!candidate.signature || candidate.signature !== this.signState(candidate)) {
			return false;
		}
		return Boolean(
			asIsoDate(candidate.lastTrustedTime) &&
				asIsoDate(candidate.lastWallClockSeen),
		);
	}

	async loadBestState() {
		const candidates = [];
		for (const statePath of this.paths) {
			const parsed = parseJson(await readFileIfExists(statePath));
			if (this.isValidState(parsed)) {
				candidates.push(parsed);
			}
		}
		candidates.sort(
			(a, b) =>
				new Date(b.updatedAt || b.lastTrustedTime).getTime() -
				new Date(a.updatedAt || a.lastTrustedTime).getTime(),
		);
		return candidates[0] || null;
	}

	async persist(force = false) {
		const now = Date.now();
		if (!force && now < this.lastPersistedAt + PERSIST_INTERVAL_MS) {
			return;
		}
		this.lastPersistedAt = now;
		const signed = {
			...this.state,
			updatedAt: new Date().toISOString(),
		};
		signed.signature = this.signState(signed);
		this.state = signed;
		await Promise.allSettled(this.paths.map((statePath) => writeJsonFile(statePath, signed)));
	}

	evaluate({ networkTimeOffset = 0, isSynced = false } = {}) {
		const wallNowMs = Date.now();
		const wallNowIso = new Date(wallNowMs).toISOString();
		const networkNowMs = wallNowMs + Number(networkTimeOffset || 0);
		const lastTrustedMs = new Date(this.state?.lastTrustedTime || 0).getTime();
		const lastWallMs = new Date(this.state?.lastWallClockSeen || 0).getTime();
		const rollbackDetected =
			lastWallMs > 0 && wallNowMs < lastWallMs - CLOCK_ROLLBACK_TOLERANCE_MS;
		const trustedNowMs = isSynced
			? networkNowMs
			: Math.max(wallNowMs, Number.isNaN(lastTrustedMs) ? 0 : lastTrustedMs);
		const trustedNowIso = new Date(trustedNowMs).toISOString();
		const nextTrustedMs = Math.max(
			Number.isNaN(lastTrustedMs) ? 0 : lastTrustedMs,
			trustedNowMs,
		);
		const nextWallMs = Math.max(
			Number.isNaN(lastWallMs) ? 0 : lastWallMs,
			rollbackDetected ? lastWallMs : wallNowMs,
		);

		this.state = {
			...(this.state || {}),
			version: STATE_VERSION,
			lastTrustedTime: new Date(nextTrustedMs).toISOString(),
			lastServerTime: isSynced
				? trustedNowIso
				: this.state?.lastServerTime || null,
			lastWallClockSeen: new Date(nextWallMs).toISOString(),
			lastMonotonicMs: Math.round(performance.now()),
			lastTimeSource: isSynced ? "server" : "local",
			rollbackCount:
				Number(this.state?.rollbackCount || 0) + (rollbackDetected ? 1 : 0),
		};

		void this.persist(isSynced || rollbackDetected);
		return {
			nowIso: trustedNowIso,
			rollbackDetected,
			lastTrustedTime: this.state.lastTrustedTime,
			lastServerTime: this.state.lastServerTime || null,
			lastWallClockSeen: this.state.lastWallClockSeen,
			source: isSynced ? "server" : "local",
		};
	}
}

export const createTrustedTimeService = (options) =>
	new TrustedTimeService(options);
