import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";

const normalizeText = (value) => `${value ?? ""}`.trim();

const normalizeComponentValue = (value) =>
	normalizeText(value).replace(/\s+/g, " ").toLowerCase();

const hashValue = (value) => {
	const normalized = normalizeComponentValue(value);
	if (!normalized) {
		return "";
	}
	return crypto.createHash("sha256").update(normalized).digest("hex");
};

const readFileIfExists = async (filePath) => {
	try {
		return await fs.readFile(filePath, "utf8");
	} catch {
		return "";
	}
};

const runCommand = (command, args = [], timeout = 1800) => {
	try {
		const result = spawnSync(command, args, {
			encoding: "utf8",
			windowsHide: true,
			timeout,
		});
		if (result.status !== 0) {
			return "";
		}
		return normalizeText(result.stdout);
	} catch {
		return "";
	}
};

const runPowerShell = (script) =>
	runCommand("powershell.exe", [
		"-NoProfile",
		"-NonInteractive",
		"-ExecutionPolicy",
		"Bypass",
		"-Command",
		script,
	]);

const firstNonEmptyLine = (value) =>
	normalizeText(value)
		.split(/\r?\n/g)
		.map((line) => normalizeText(line))
		.filter(Boolean)
		.find((line) => !/^(uuid|serialnumber|model|processorid|volume)/i.test(line)) ||
	"";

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

const readLinuxIdentifiers = async () => ({
	machineGuid:
		normalizeText(await readFileIfExists("/etc/machine-id")) ||
		normalizeText(await readFileIfExists("/var/lib/dbus/machine-id")),
	systemUuid: normalizeText(
		await readFileIfExists("/sys/class/dmi/id/product_uuid"),
	),
	motherboardSerial: normalizeText(
		await readFileIfExists("/sys/class/dmi/id/board_serial"),
	),
	diskSerial:
		normalizeText(await readFileIfExists("/sys/block/sda/device/serial")) ||
		normalizeText(await readFileIfExists("/sys/block/nvme0n1/device/serial")),
});

const readMacIdentifiers = () => {
	const platformOutput = runCommand("/usr/sbin/ioreg", [
		"-rd1",
		"-c",
		"IOPlatformExpertDevice",
	]);
	const systemUuid = normalizeText(
		platformOutput.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/i)?.[1],
	);
	const motherboardSerial = normalizeText(
		platformOutput.match(/"IOPlatformSerialNumber"\s*=\s*"([^"]+)"/i)?.[1],
	);
	const diskOutput = runCommand("/usr/sbin/diskutil", ["info", "/"]);
	const volumeId = normalizeText(
		diskOutput.match(/Volume UUID:\s*([^\n]+)/i)?.[1] ||
			diskOutput.match(/APFS Volume UUID:\s*([^\n]+)/i)?.[1],
	);
	return {
		systemUuid,
		machineGuid: systemUuid,
		motherboardSerial,
		volumeId,
	};
};

const readWindowsIdentifiers = () => {
	const machineGuid = normalizeText(
		runPowerShell(
			"(Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Cryptography').MachineGuid",
		),
	);
	const systemUuid =
		normalizeText(
			runPowerShell("(Get-CimInstance Win32_ComputerSystemProduct).UUID"),
		) || firstNonEmptyLine(runCommand("wmic", ["csproduct", "get", "uuid"]));
	const motherboardSerial =
		normalizeText(runPowerShell("(Get-CimInstance Win32_BaseBoard).SerialNumber")) ||
		firstNonEmptyLine(runCommand("wmic", ["baseboard", "get", "serialnumber"]));
	const diskSerial =
		normalizeText(
			runPowerShell(
				"(Get-CimInstance Win32_DiskDrive | Select-Object -First 1 -ExpandProperty SerialNumber)",
			),
		) || firstNonEmptyLine(runCommand("wmic", ["diskdrive", "get", "serialnumber"]));
	const volumeId = firstNonEmptyLine(runCommand("cmd.exe", ["/c", "vol", "C:"]));
	const cpuId =
		normalizeText(runPowerShell("(Get-CimInstance Win32_Processor).ProcessorId")) ||
		firstNonEmptyLine(runCommand("wmic", ["cpu", "get", "processorid"]));
	return {
		machineGuid,
		systemUuid,
		motherboardSerial,
		diskSerial,
		volumeId,
		cpuId,
	};
};

const readPlatformIdentifiers = async () => {
	if (process.platform === "win32") {
		return readWindowsIdentifiers();
	}
	if (process.platform === "darwin") {
		return readMacIdentifiers();
	}
	if (process.platform === "linux") {
		return readLinuxIdentifiers();
	}
	return {};
};

const buildLegacyDeviceHash = ({ machineIdentifier, macAddresses }) => {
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

	return crypto
		.createHash("sha256")
		.update(fingerprintSource || `${os.platform()}|${os.arch()}|fallback`)
		.digest("hex");
};

const buildComponent = (key, value, weight, stable = true) => ({
	key,
	hash: hashValue(value),
	weight,
	stable,
});

const buildComponentMap = (components) =>
	components.reduce((output, component) => {
		if (component.hash) {
			output[component.key] = {
				hash: component.hash,
				weight: component.weight,
				stable: component.stable,
			};
		}
		return output;
	}, {});

export const buildDeviceFingerprint = async () => {
	const identifiers = await readPlatformIdentifiers();
	const macAddresses = getMacAddresses();
	const cpuModel = os.cpus()?.[0]?.model || "";
	const hostname = normalizeText(os.hostname()) || "unknown";
	const platform = os.platform();
	const arch = os.arch();
	const machineIdentifier =
		normalizeText(identifiers.machineGuid) ||
		normalizeText(identifiers.systemUuid) ||
		"";

	const components = [
		buildComponent("machineGuid", identifiers.machineGuid, 25),
		buildComponent("systemUuid", identifiers.systemUuid, 25),
		buildComponent("diskSerial", identifiers.diskSerial, 18),
		buildComponent("volumeId", identifiers.volumeId, 12, false),
		buildComponent("cpuId", identifiers.cpuId, 10),
		buildComponent("cpuModel", cpuModel, 6, false),
		buildComponent("motherboardSerial", identifiers.motherboardSerial, 18),
		buildComponent("platformArch", `${platform}|${arch}`, 4, false),
		buildComponent("hostname", hostname, 2, false),
		buildComponent("macSet", macAddresses.join("|"), 5, false),
	];
	const componentMap = buildComponentMap(components);
	const componentPairs = Object.keys(componentMap)
		.sort((a, b) => a.localeCompare(b))
		.map((key) => `${key}:${componentMap[key].hash}`);
	const compositeHash = crypto
		.createHash("sha256")
		.update(componentPairs.join("|") || `${platform}|${arch}|fallback`)
		.digest("hex");
	const legacyDeviceHash = buildLegacyDeviceHash({
		machineIdentifier,
		macAddresses,
	});
	const labelParts = [hostname, `${platform}-${arch}`].filter(Boolean);

	return {
		deviceHash: legacyDeviceHash,
		legacyDeviceHash,
		compositeHash,
		components: componentMap,
		deviceLabel: labelParts.join(" ").trim() || "unknown-device",
		platform,
		arch,
		hostname,
	};
};

export const calculateFingerprintMatch = (
	currentFingerprint,
	licensedFingerprint,
) => {
	const currentComponents = currentFingerprint?.components || {};
	const licensedComponents = licensedFingerprint?.components || {};
	const keys = Object.keys(licensedComponents);
	let possible = 0;
	let matched = 0;
	const matchedKeys = [];
	const missingKeys = [];
	for (const key of keys) {
		const current = currentComponents[key];
		const licensed = licensedComponents[key];
		const weight = Math.max(
			Number(current?.weight) || 0,
			Number(licensed?.weight) || 0,
			1,
		);
		if (!current?.hash && !licensed?.hash) {
			continue;
		}
		possible += weight;
		if (current?.hash && licensed?.hash && current.hash === licensed.hash) {
			matched += weight;
			matchedKeys.push(key);
		} else {
			missingKeys.push(key);
		}
	}
	const score = possible > 0 ? Math.round((matched / possible) * 100) : 0;
	return {
		score,
		threshold: Number(licensedFingerprint?.threshold) || 75,
		matchedKeys,
		missingKeys,
	};
};
