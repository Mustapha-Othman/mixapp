import type { PhoneFixProApi } from "./database";

declare global {
	interface Window {
		api?: PhoneFixProApi;
	}
}

export {};
