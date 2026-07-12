import fs from "node:fs/promises";
import path from "node:path";

const rendererRoot = path.resolve(".vite/renderer/main_window");
const html = await fs.readFile(path.join(rendererRoot, "index.html"), "utf8");
const assetMatches = [
	...html.matchAll(/<(?:script|link)[^>]+(?:src|href)="\.\/(assets\/[^"]+\.(?:js|css))"/g),
];
const initialAssets = [...new Set(assetMatches.map((match) => match[1]))];
if (initialAssets.length === 0) {
	throw new Error("No initial renderer assets found. Run an Electron Forge package/build first.");
}

const assets = await Promise.all(
	initialAssets.map(async (relativePath) => ({
		path: relativePath,
		bytes: (await fs.stat(path.join(rendererRoot, relativePath))).size,
	})),
);
const initialJsBytes = assets.filter((asset) => asset.path.endsWith(".js")).reduce((sum, asset) => sum + asset.bytes, 0);
const initialCssBytes = assets.filter((asset) => asset.path.endsWith(".css")).reduce((sum, asset) => sum + asset.bytes, 0);
const maxInitialJsBytes = 850 * 1024;

console.log(
	JSON.stringify(
		{
			budget: { initialJsBytes: maxInitialJsBytes },
			actual: { initialJsBytes, initialCssBytes },
			assets,
		},
		null,
		2,
	),
);

if (initialJsBytes > maxInitialJsBytes) {
	throw new Error(`Initial JavaScript is ${initialJsBytes} bytes; budget is ${maxInitialJsBytes} bytes.`);
}
