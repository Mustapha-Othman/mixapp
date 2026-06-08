const isEnabled = () => process.env.UNO_TEST_DIAGNOSTICS !== "0";

export const createTestDiagnostics = (suiteName) => {
	const startedAt = Date.now();
	let lastPhase = "created";

	const log = (phase, details = undefined) => {
		lastPhase = phase;
		if (!isEnabled()) {
			return;
		}
		const elapsedMs = Date.now() - startedAt;
		const payload =
			details === undefined
				? ""
				: ` ${JSON.stringify(details, (_key, value) => (typeof value === "bigint" ? value.toString() : value))}`;
		console.error(`[${suiteName}] ${phase} +${elapsedMs}ms${payload}`);
	};

	const installProcessHandlers = () => {
		process.on("uncaughtException", (error) => {
			log("uncaughtException", {
				lastPhase,
				message: error?.message || String(error),
				stack: error?.stack,
			});
			process.exitCode = 1;
		});
		process.on("unhandledRejection", (reason) => {
			log("unhandledRejection", {
				lastPhase,
				message: reason?.message || String(reason),
				stack: reason?.stack,
			});
			process.exitCode = 1;
		});
	};

	return {
		getLastPhase: () => lastPhase,
		installProcessHandlers,
		log,
	};
};
