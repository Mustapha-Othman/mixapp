export const toFileImageSrc = (value?: string | null) => {
	const normalizedValue = `${value ?? ""}`.trim();
	if (!normalizedValue) {
		return null;
	}

	const toProtocolUrl = (rawPath: string) =>
		`unolitesystem-media://local/image?path=${encodeURIComponent(rawPath)}`;

	if (
		normalizedValue.startsWith("data:") ||
		normalizedValue.startsWith("http://") ||
		normalizedValue.startsWith("https://")
	) {
		return normalizedValue;
	}

	if (normalizedValue.startsWith("file://")) {
		try {
			const fileUrl = new URL(normalizedValue);
			const pathname = decodeURIComponent(fileUrl.pathname);
			const resolvedPath =
				/^[A-Za-z]:\//.test(pathname.slice(1)) ? pathname.slice(1) : pathname;
			return toProtocolUrl(resolvedPath);
		} catch {
			// Fall through to raw path handling.
		}
	}

	const withForwardSlashes = normalizedValue.replace(/\\/g, "/");
	return toProtocolUrl(withForwardSlashes);
};
