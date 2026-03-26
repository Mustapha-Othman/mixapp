import type { UnoLiteSystemApi } from "./database";

declare global {
	interface Window {
		api?: UnoLiteSystemApi;
	}
}

export {};
