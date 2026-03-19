import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export const normalizeText = (value) => `${value ?? ""}`.trim();

export const parseArgs = (argv = process.argv.slice(2)) => {
	const output = { _: [] };
	for (let index = 0; index < argv.length; index += 1) {
		const token = argv[index];
		if (!token.startsWith("--")) {
			output._.push(token);
			continue;
		}
		const key = token.slice(2);
		const nextToken = argv[index + 1];
		if (!nextToken || nextToken.startsWith("--")) {
			output[key] = true;
			continue;
		}
		output[key] = nextToken;
		index += 1;
	}
	return output;
};

export const normalizeJsonForSignature = (value) => {
	if (Array.isArray(value)) {
		return value.map((item) => normalizeJsonForSignature(item));
	}
	if (value && typeof value === "object") {
		return Object.keys(value)
			.sort((a, b) => a.localeCompare(b))
			.reduce((acc, key) => {
				acc[key] = normalizeJsonForSignature(value[key]);
				return acc;
			}, {});
	}
	return value;
};

export const stableStringify = (value) =>
	JSON.stringify(normalizeJsonForSignature(value));

export const ensureIsoDate = (value, fieldName) => {
	const text = normalizeText(value);
	const parsed = new Date(text);
	if (!text || Number.isNaN(parsed.getTime())) {
		throw new Error(`Invalid date for ${fieldName}. Use ISO format.`);
	}
	return parsed.toISOString();
};

export const ensurePositiveInteger = (value, fallback = 0) => {
	const parsed = Number.parseInt(`${value ?? ""}`, 10);
	if (!Number.isInteger(parsed) || parsed < 0) {
		return fallback;
	}
	return parsed;
};

export const readJsonFile = async (filePath) => {
	const content = await fs.readFile(filePath, "utf8");
	return JSON.parse(content);
};

export const writeJsonFile = async (filePath, value) => {
	await fs.mkdir(path.dirname(filePath), { recursive: true });
	await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
};

export const readPrivateKey = async (privateKeyPath) => {
	const keyPem = await fs.readFile(privateKeyPath, "utf8");
	return crypto.createPrivateKey(keyPem);
};

export const signPayload = (payload, privateKeyObject) => {
	const message = Buffer.from(stableStringify(payload), "utf8");
	const keyType = privateKeyObject.asymmetricKeyType;
	const signAlgorithm = ["ed25519", "ed448"].includes(keyType)
		? null
		: "sha256";
	return crypto.sign(signAlgorithm, message, privateKeyObject).toString("base64");
};

export const buildLicenseEnvelope = ({ payload, privateKeyObject, keyId = null }) => ({
	payload,
	signature: signPayload(payload, privateKeyObject),
	...(normalizeText(keyId) ? { keyId: normalizeText(keyId) } : {}),
});

export const hashActivationCode = (value) =>
	crypto
		.createHash("sha256")
		.update(normalizeText(value).toUpperCase())
		.digest("hex");
