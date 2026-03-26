#!/usr/bin/env node
import crypto from "node:crypto";
import http from "node:http";
import path from "node:path";
import {
	buildLicenseEnvelope,
	ensureIsoDate,
	ensurePositiveInteger,
	hashActivationCode,
	normalizeText,
	parseArgs,
	readJsonFile,
	readPrivateKey,
	writeJsonFile,
} from "./_shared.mjs";

const args = parseArgs();

if (args.help || args.h) {
	console.log(`Usage:
  node scripts/license/mock-server.mjs \\
    --private-key license/keys/private.pem \\
    --codes-file license/activation-codes.json \\
    --port 8787

POST /activate payload:
  {
    "activationCode": "CODE-123",
    "challenge": {
      "type": "UNOLITESYSTEM_OFFLINE_CHALLENGE",
      "machine": { "hash": "..." }
    }
  }

Response:
  { "license": { "payload": { ... }, "signature": "..." } }
`);
	process.exit(0);
}

const privateKeyPath = normalizeText(args["private-key"]);
if (!privateKeyPath) {
	throw new Error("--private-key is required.");
}

const codesFilePath = path.resolve(
	process.cwd(),
	normalizeText(args["codes-file"] || process.env.UNOLITESYSTEM_LICENSE_CODES_FILE) ||
		"license/activation-codes.json",
);
const port = Number.parseInt(`${args.port || process.env.PORT || "8787"}`, 10) || 8787;

const privateKeyObject = await readPrivateKey(path.resolve(process.cwd(), privateKeyPath));

const readCodesState = async () => {
	try {
		const state = await readJsonFile(codesFilePath);
		if (!state || typeof state !== "object") {
			return { codes: {} };
		}
		return {
			codes: state.codes && typeof state.codes === "object" ? state.codes : {},
		};
	} catch {
		return { codes: {} };
	}
};

const saveCodesState = async (state) => {
	await writeJsonFile(codesFilePath, state);
};

const respondJson = (response, statusCode, payload) => {
	response.writeHead(statusCode, {
		"Content-Type": "application/json",
	});
	response.end(`${JSON.stringify(payload)}\n`);
};

const parseRequestBody = async (request) =>
	new Promise((resolve, reject) => {
		let raw = "";
		request.on("data", (chunk) => {
			raw += chunk;
			if (raw.length > 1024 * 1024) {
				reject(new Error("Payload too large."));
			}
		});
		request.on("end", () => {
			try {
				resolve(raw ? JSON.parse(raw) : {});
			} catch {
				reject(new Error("Invalid JSON payload."));
			}
		});
		request.on("error", reject);
	});

const buildLicenseFromRequest = ({ activationCode, challenge, codeEntry }) => {
	const machineHash = normalizeText(challenge?.machine?.hash).toLowerCase();
	if (!machineHash) {
		throw new Error("Challenge machine hash is required.");
	}

	const expiresAt = ensureIsoDate(codeEntry.expiresAt, "codes.expiresAt");
	const issuedAt = new Date().toISOString();
	const gracePeriodDays = ensurePositiveInteger(codeEntry.gracePeriodDays, 7);
	const maxDevices = Math.max(1, ensurePositiveInteger(codeEntry.maxDevices, 1));
	const features = Array.isArray(codeEntry.features)
		? codeEntry.features.map((feature) => normalizeText(feature)).filter(Boolean)
		: ["core"];

	const payload = {
		version: 1,
		licenseId:
			typeof crypto.randomUUID === "function"
				? crypto.randomUUID()
				: `license-${Date.now()}-${Math.round(Math.random() * 1_000_000)}`,
		customerName: normalizeText(codeEntry.customerName) || "Customer",
		customerEmail: normalizeText(codeEntry.customerEmail) || null,
		issuedAt,
		notBefore: issuedAt,
		expiresAt,
		gracePeriodDays,
		maxDevices,
		features,
		deviceHash: machineHash,
		metadata: {
			issuedBy: "mock-license-server",
			activationCodeHash: hashActivationCode(activationCode),
			sourceChallengeId: normalizeText(challenge?.challengeId) || null,
		},
	};

	return buildLicenseEnvelope({
		payload,
		privateKeyObject,
		keyId: normalizeText(args["key-id"]),
	});
};

const server = http.createServer(async (request, response) => {
	try {
		if (request.method === "GET" && request.url === "/health") {
			respondJson(response, 200, { ok: true });
			return;
		}

		if (request.method !== "POST" || request.url !== "/activate") {
			respondJson(response, 404, { error: "Not found." });
			return;
		}

		const body = await parseRequestBody(request);
		const activationCode = normalizeText(body?.activationCode).toUpperCase();
		const challenge = body?.challenge;
		if (!activationCode) {
			respondJson(response, 400, { error: "Activation code is required." });
			return;
		}
		if (!challenge || normalizeText(challenge.type) !== "UNOLITESYSTEM_OFFLINE_CHALLENGE") {
			respondJson(response, 400, { error: "Valid activation challenge is required." });
			return;
		}

		const state = await readCodesState();
		const codeEntry = state.codes[activationCode];
		if (!codeEntry) {
			respondJson(response, 404, { error: "Activation code not found." });
			return;
		}

		const machineHash = normalizeText(challenge?.machine?.hash).toLowerCase();
		if (!machineHash) {
			respondJson(response, 400, { error: "Challenge machine hash is required." });
			return;
		}

		const maxDevices = Math.max(1, ensurePositiveInteger(codeEntry.maxDevices, 1));
		const activations = Array.isArray(codeEntry.activations) ? codeEntry.activations : [];
		const alreadyActivated = activations.some(
			(item) => normalizeText(item?.deviceHash).toLowerCase() === machineHash,
		);
		if (!alreadyActivated && activations.length >= maxDevices) {
			respondJson(response, 403, {
				error: "Activation limit reached for this code.",
			});
			return;
		}

		if (!alreadyActivated) {
			activations.push({
				deviceHash: machineHash,
				activatedAt: new Date().toISOString(),
			});
			codeEntry.activations = activations;
			state.codes[activationCode] = codeEntry;
			await saveCodesState(state);
		}

		const license = buildLicenseFromRequest({ activationCode, challenge, codeEntry });
		respondJson(response, 200, { ok: true, license });
	} catch (error) {
		respondJson(response, 500, {
			error: error instanceof Error ? error.message : "Unexpected server error.",
		});
	}
});

server.listen(port, () => {
	console.log(`Mock license server listening on http://localhost:${port}`);
	console.log(`Codes file: ${codesFilePath}`);
});
