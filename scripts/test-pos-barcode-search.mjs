import assert from "node:assert/strict";
import { canUseVisibleProductAfterBarcodeMiss, normalizeBarcodeCode } from "../src/renderer/utils/posBarcode.ts";

assert.equal(normalizeBarcodeCode(" ١٢٣٤٥ "), "12345");
assert.equal(normalizeBarcodeCode(" ۱۲۳۴۵ "), "12345");
assert.equal(normalizeBarcodeCode(" SKU-١۲٣ "), "SKU-123");

assert.equal(
	canUseVisibleProductAfterBarcodeMiss("NEW-BARCODE-123", "old search"),
	false,
	"stale search results must never be used after an exact barcode miss",
);
assert.equal(
	canUseVisibleProductAfterBarcodeMiss(" Product Name ", "product name"),
	true,
	"settled manual search may still use the focused visible product",
);

console.log("POS barcode search regression checks passed.");
