# Licensing (Offline + Online Activation)

This project now enforces signed licenses in the Electron main process.

## What is implemented

- Signed license envelope verification in `src/main/licenseManager.js`
- Machine-bound license validation (device hash)
- Local encrypted license storage (Electron `safeStorage` when available)
- Global IPC license gate (`licenseRequired` defaults to `true`)
- Pre-login activation UI in renderer
- Online activation flow (`api:license:activateOnline`)
- Offline challenge/response flow (`api:license:saveChallenge`, `api:license:import`)
- Grace period support after expiry (`gracePeriodDays`)
- Feature enforcement:
  - `core` for standard app operations
  - `reports` for reports/audit endpoints and reports UI

## License format

Envelope JSON:

```json
{
  "payload": {
    "version": 2,
    "licenseId": "...",
    "customerName": "...",
    "customerEmail": "...",
    "issuedAt": "ISO",
    "notBefore": "ISO",
    "expiresAt": "ISO",
    "gracePeriodDays": 7,
    "allowedOfflineDays": 90,
    "maxDevices": 1,
    "features": ["core"],
    "deviceFingerprintHash": "sha256-hex",
    "fingerprint": {
      "schema": "unolitesystem-v2",
      "threshold": 75,
      "components": {
        "machineGuid": { "hash": "sha256-hex", "weight": 25, "stable": true }
      }
    },
    "metadata": {}
  },
  "signature": "base64",
  "keyId": "optional"
}
```

The app verifies the signature with a public key and rejects invalid, legacy v1, or low-score device matches.

## 1) Generate keys (one-time)

```bash
yarn license:keys
```

Files are generated under `license/keys/`:
- `private.pem` (secret, never ship)
- `public.pem` (ship to app)
- `public.b64.txt` (for env usage)

## 2) Configure app public key

For development, you may set one of these before running the app:

- `UNOLITESYSTEM_LICENSE_PUBLIC_KEY` (PEM text; `\n` allowed)
- `UNOLITESYSTEM_LICENSE_PUBLIC_KEY_B64` (base64 PEM)
- `UNOLITESYSTEM_LICENSE_PUBLIC_KEY_PATH` (path to PEM)

For packaged production builds, environment public-key overrides are ignored. The app reads the bundled `license/public-key.pem` from inside the signed app package.

Optional development online endpoint:

- `UNOLITESYSTEM_LICENSE_ACTIVATION_ENDPOINT`

For packaged production builds, the activation endpoint is fixed in the app code so users cannot redirect trusted time or activation checks with environment variables.

## 3) Offline challenge/response activation

### On customer machine (no internet)

- In app activation screen, click `Save Offline Challenge`
- Transfer the generated JSON challenge to your licensing workstation

### On licensing workstation

Issue a machine-bound license from the challenge:

```bash
node scripts/license/issue-license.mjs \
  --private-key license/keys/private.pem \
  --challenge /path/to/challenge.json \
  --customer "Customer Name" \
  --customer-email owner@example.com \
  --expires-at 2027-12-31T23:59:59.000Z \
  --features core,reports \
  --max-devices 1 \
  --grace-days 7 \
  --out /tmp/customer-license.json
```

### Back on customer machine

- Import the generated license file with `Import License File`

## 4) Online activation (optional)

Start the included mock activation server:

```bash
cp license/activation-codes.example.json license/activation-codes.json
node scripts/license/mock-server.mjs \
  --private-key license/keys/private.pem \
  --codes-file license/activation-codes.json \
  --port 8787
```

Set app endpoint:

```bash
export UNOLITESYSTEM_LICENSE_ACTIVATION_ENDPOINT=http://localhost:8787/activate
```

Then activate from app with activation code.

## 5) Security checklist for production

- Keep signing private key off developer laptops (HSM/KMS preferred)
- Code sign Electron builds (macOS + Windows)
- Keep license checks in main process (already implemented)
- Keep short expiry + renewal cadence (for revocation control)
- Monitor activations and enforce code/device limits server-side
- Treat offline licensing as tamper resistance, not absolute prevention

Note: packaged builds require `safeStorage` availability for license persistence.
