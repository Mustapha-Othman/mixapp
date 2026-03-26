#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {
	buildLicenseEnvelope,
	ensureIsoDate,
	ensurePositiveInteger,
	hashActivationCode,
	normalizeText,
	parseArgs,
	readPrivateKey,
} from "./_shared.mjs";

const args = parseArgs();

if (args.help || args.h) {
	console.log(`Usage:
  node scripts/license/issue-license.mjs \\
    --private-key license/keys/private.pem \\
    --customer "Acme Repairs" \\
    --expires-at 2027-12-31T23:59:59.000Z \\
    --device-hash <hash> \\
    --out license/acme-device-1.json

Options:
  --challenge <path>      Read device hash from an offline challenge file
  --activation-code <code>  Hashes code into metadata.activationCodeHash
  --customer-email <mail>
  --grace-days <n>        Default 7
  --max-devices <n>       Default 1 (tracked by your server tooling)
  --features a,b,c        Default "core"
  --license-id <id>       Default random UUID
  --issued-at <iso>       Default now
  --not-before <iso>      Default issuedAt
  --key-id <id>           Optional key identifier included in envelope
  --metadata-json <json>  Extra metadata object merged into payload.metadata
`);
	process.exit(0);
}

const privateKeyPath = normalizeText(args["private-key"]);
const challengePath = normalizeText(args.challenge);
const customerName = normalizeText(args.customer);
const customerEmail = normalizeText(args["customer-email"]);
const expiresAtRaw = normalizeText(args["expires-at"]);
const deviceHashArg = normalizeText(args["device-hash"]).toLowerCase();
const outputPath = path.resolve(process.cwd(), normalizeText(args.out) || "license/license.json");

if (!privateKeyPath) {
	throw new Error("--private-key is required.");
}
if (!customerName) {
	throw new Error("--customer is required.");
}
if (!expiresAtRaw) {
	throw new Error("--expires-at is required.");
}

let challengePayload = null;
if (challengePath) {
	const challengeContent = await fs.readFile(challengePath, "utf8");
	challengePayload = JSON.parse(challengeContent);
}

const challengeDeviceHash = normalizeText(challengePayload?.machine?.hash).toLowerCase();
const challengeActivationCode = normalizeText(challengePayload?.activationCode);
const deviceHash = deviceHashArg || challengeDeviceHash;
if (!deviceHash) {
	throw new Error("Provide --device-hash or --challenge with machine.hash.");
}

const expiresAt = ensureIsoDate(expiresAtRaw, "expires-at");
const issuedAt = args["issued-at"]
	? ensureIsoDate(args["issued-at"], "issued-at")
	: new Date().toISOString();
const notBefore = args["not-before"]
	? ensureIsoDate(args["not-before"], "not-before")
	: issuedAt;
const gracePeriodDays = ensurePositiveInteger(args["grace-days"], 7);
const maxDevices = Math.max(1, ensurePositiveInteger(args["max-devices"], 1));
const features = normalizeText(args.features)
	? normalizeText(args.features)
			.split(",")
			.map((feature) => normalizeText(feature))
			.filter(Boolean)
	: ["core"];

let extraMetadata = {};
if (normalizeText(args["metadata-json"])) {
	try {
		extraMetadata = JSON.parse(args["metadata-json"]);
	} catch {
		throw new Error("--metadata-json must be valid JSON.");
	}
}

const activationCode = normalizeText(args["activation-code"]) || challengeActivationCode;
const metadata = {
	issuedBy: normalizeText(args["issued-by"]) || "unolitesystem-license-cli",
	issuedAt,
	...(activationCode
		? {
				activationCodeHash: hashActivationCode(activationCode),
			}
		: {}),
	...(challengePayload?.challengeId
		? {
				sourceChallengeId: challengePayload.challengeId,
			}
		: {}),
	...extraMetadata,
};

const payload = {
	version: 1,
	licenseId:
		normalizeText(args["license-id"]) ||
		(typeof crypto.randomUUID === "function"
			? crypto.randomUUID()
			: `license-${Date.now()}-${Math.round(Math.random() * 1_000_000)}`),
	customerName,
	customerEmail: customerEmail || null,
	issuedAt,
	notBefore,
	expiresAt,
	gracePeriodDays,
	maxDevices,
	features,
	deviceHash,
	metadata,
};

const privateKeyObject = await readPrivateKey(path.resolve(process.cwd(), privateKeyPath));
const envelope = buildLicenseEnvelope({
	payload,
	privateKeyObject,
	keyId: args["key-id"],
});

await fs.mkdir(path.dirname(outputPath), { recursive: true });
await fs.writeFile(outputPath, `${JSON.stringify(envelope, null, 2)}\n`, "utf8");

console.log(`License written: ${outputPath}`);
console.log(`License ID: ${payload.licenseId}`);
console.log(`Device hash: ${payload.deviceHash}`);
console.log(`Expires at: ${payload.expiresAt}`);
