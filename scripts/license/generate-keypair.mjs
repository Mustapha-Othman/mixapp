#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "./_shared.mjs";

const args = parseArgs();

if (args.help || args.h) {
	console.log(`Usage:
  node scripts/license/generate-keypair.mjs [--out-dir license/keys] [--force]

Outputs:
  - private.pem (keep secret, never ship in the app)
  - public.pem  (ship with app / set in env)
  - public.b64.txt (optional env convenience)
`);
	process.exit(0);
}

const outDir = path.resolve(process.cwd(), args["out-dir"] || "license/keys");
const force = Boolean(args.force);
const privateKeyPath = path.join(outDir, "private.pem");
const publicKeyPath = path.join(outDir, "public.pem");
const publicBase64Path = path.join(outDir, "public.b64.txt");

const ensureWritable = async (filePath) => {
	try {
		await fs.access(filePath);
	} catch {
		// Missing files are fine.
		return;
	}
	if (!force) {
		throw new Error(`File exists: ${filePath}. Use --force to overwrite.`);
	}
};

await fs.mkdir(outDir, { recursive: true });
await Promise.all([
	ensureWritable(privateKeyPath),
	ensureWritable(publicKeyPath),
	ensureWritable(publicBase64Path),
]);

const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
const privatePem = privateKey.export({ type: "pkcs8", format: "pem" });
const publicPem = publicKey.export({ type: "spki", format: "pem" });

await fs.writeFile(privateKeyPath, privatePem, { encoding: "utf8", mode: 0o600 });
await fs.writeFile(publicKeyPath, publicPem, "utf8");
await fs.writeFile(publicBase64Path, Buffer.from(publicPem).toString("base64"), "utf8");

try {
	await fs.chmod(privateKeyPath, 0o600);
} catch {
	// Ignore chmod issues on filesystems that do not support unix perms.
}

console.log(`Generated keypair in ${outDir}`);
console.log(`Private key: ${privateKeyPath}`);
console.log(`Public key:  ${publicKeyPath}`);
console.log(`Public b64:  ${publicBase64Path}`);
