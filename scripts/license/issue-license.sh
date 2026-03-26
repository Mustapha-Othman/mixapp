#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DATE_TAG="$(date +%F)"

DEFAULT_PRIVATE_KEY="${ROOT_DIR}/license/keys/private.pem"
DEFAULT_CHALLENGE="${HOME}/Downloads/challenge.json"
DEFAULT_CUSTOMER="iFixBNS"
DEFAULT_CUSTOMER_EMAIL="-"
DEFAULT_EXPIRES_AT="2030-12-31T23:59:59.000Z"
DEFAULT_FEATURES="all"
DEFAULT_MAX_DEVICES="1"
DEFAULT_GRACE_DAYS="3"

prompt_required() {
	local label="$1"
	local default_value="${2-}"
	local value=""

	while true; do
		if [[ -n "$default_value" ]]; then
			read -r -p "${label} [${default_value}]: " value
			value="${value:-$default_value}"
		else
			read -r -p "${label}: " value
		fi

		if [[ -n "$value" ]]; then
			printf '%s\n' "$value"
			return
		fi

		echo "This value is required."
	done
}

prompt_optional() {
	local label="$1"
	local default_value="${2-}"
	local value=""

	if [[ -n "$default_value" ]]; then
		read -r -p "${label} [${default_value}] (use '-' for empty): " value
		if [[ "$value" == "-" ]]; then
			value=""
		elif [[ -z "$value" ]]; then
			value="$default_value"
		fi
	else
		read -r -p "${label} (press Enter to skip): " value
	fi

	printf '%s\n' "$value"
}

slugify() {
	local value="$1"
	value="$(printf '%s' "$value" | tr '[:upper:]' '[:lower:]')"
	value="$(printf '%s' "$value" | tr -cs 'a-z0-9' '-')"
	value="${value#-}"
	value="${value%-}"
	printf '%s' "${value:-license}"
}

normalize_expires_at() {
	local raw="$1"
	local value="$raw"
	value="${value#"${value%%[![:space:]]*}"}"
	value="${value%"${value##*[![:space:]]}"}"

	if [[ "$value" =~ ^([0-9]{1,2})/([0-9]{1,2})/([0-9]{4})$ ]]; then
		local converted=""
		if ! converted="$(
			node -e '
				const input = process.argv[1];
				const match = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
				if (!match) process.exit(1);
				const day = Number(match[1]);
				const month = Number(match[2]);
				const year = Number(match[3]);
				const dt = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 0));
				const isValid =
					dt.getUTCFullYear() === year &&
					dt.getUTCMonth() === month - 1 &&
					dt.getUTCDate() === day;
				if (!isValid) process.exit(1);
				process.stdout.write(dt.toISOString());
			' "$value"
		)"; then
			echo "Invalid DD/MM/YYYY date: $value" >&2
			exit 1
		fi
		printf '%s\n' "$converted"
		return
	fi

	if [[ "$value" =~ ^([0-9]{4})-([0-9]{2})-([0-9]{2})$ ]]; then
		local converted=""
		if ! converted="$(
			node -e '
				const input = process.argv[1];
				const match = input.match(/^(\d{4})-(\d{2})-(\d{2})$/);
				if (!match) process.exit(1);
				const year = Number(match[1]);
				const month = Number(match[2]);
				const day = Number(match[3]);
				const dt = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 0));
				const isValid =
					dt.getUTCFullYear() === year &&
					dt.getUTCMonth() === month - 1 &&
					dt.getUTCDate() === day;
				if (!isValid) process.exit(1);
				process.stdout.write(dt.toISOString());
			' "$value"
		)"; then
			echo "Invalid YYYY-MM-DD date: $value" >&2
			exit 1
		fi
		printf '%s\n' "$converted"
		return
	fi

	printf '%s\n' "$value"
}

echo "Issue UnoLiteSystem License"
echo

private_key="$(prompt_required "Private key path" "$DEFAULT_PRIVATE_KEY")"
challenge="$(prompt_required "Challenge JSON path" "$DEFAULT_CHALLENGE")"
customer="$(prompt_required "Customer name" "$DEFAULT_CUSTOMER")"
customer_email="$(prompt_optional "Customer email" "$DEFAULT_CUSTOMER_EMAIL")"
expires_input="$(prompt_required "Expires at (DD/MM/YYYY or ISO-8601)" "$DEFAULT_EXPIRES_AT")"
expires_at="$(normalize_expires_at "$expires_input")"
features="$(prompt_required "Features (comma-separated or all)" "$DEFAULT_FEATURES")"
max_devices="$(prompt_required "Max devices" "$DEFAULT_MAX_DEVICES")"
grace_days="$(prompt_required "Grace days" "$DEFAULT_GRACE_DAYS")"

default_out="${HOME}/Downloads/$(slugify "$customer")-${DATE_TAG}.json"
out_path="$(prompt_required "Output file path" "$default_out")"

if [[ ! -f "$private_key" ]]; then
	echo "Private key not found: $private_key" >&2
	exit 1
fi

if [[ ! -f "$challenge" ]]; then
	echo "Challenge file not found: $challenge" >&2
	exit 1
fi

cmd=(
	node
	"${ROOT_DIR}/scripts/license/issue-license.mjs"
	--private-key "$private_key"
	--challenge "$challenge"
	--customer "$customer"
	--expires-at "$expires_at"
	--features "$features"
	--max-devices "$max_devices"
	--grace-days "$grace_days"
	--out "$out_path"
)

if [[ -n "$customer_email" ]]; then
	cmd+=(--customer-email "$customer_email")
fi

echo
echo "Expires at normalized to: $expires_at"
echo
echo "Running command:"
printf ' %q' "${cmd[@]}"
echo
echo

"${cmd[@]}"
