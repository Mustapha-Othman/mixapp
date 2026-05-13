import { create } from "zustand";
import type { ApiListResult, InventoryItem } from "../../types/database";

type SortOrder = "asc" | "desc";

type StateUpdater<T> = T | ((previous: T) => T);

export type InventoryQueryState = {
	page: number;
	pageSize: number;
	search: string;
	category: string;
	type: string;
	supplierId: string;
	stockState: string;
	sortBy: string;
	sortOrder: SortOrder;
};

const emptyResult = <T,>(): ApiListResult<T> => ({
	rows: [],
	total: 0,
	page: 1,
	pageSize: 25,
	totalPages: 1,
});

export const INITIAL_INVENTORY_QUERY: InventoryQueryState = {
	page: 1,
	pageSize: 25,
	search: "",
	category: "",
	type: "",
	supplierId: "",
	stockState: "",
	sortBy: "updatedAt",
	sortOrder: "desc",
};

type InventoryStoreState = {
	inventoryQuery: InventoryQueryState;
	inventory: ApiListResult<InventoryItem>;
	setInventoryQuery: (nextValue: StateUpdater<InventoryQueryState>) => void;
	setInventory: (nextValue: ApiListResult<InventoryItem>) => void;
	resetInventoryStore: () => void;
};

export const useInventoryStore = create<InventoryStoreState>((set) => ({
	inventoryQuery: INITIAL_INVENTORY_QUERY,
	inventory: emptyResult<InventoryItem>(),
	setInventoryQuery: (nextValue) =>
		set((state) => ({
			inventoryQuery:
				typeof nextValue === "function"
					? nextValue(state.inventoryQuery)
					: nextValue,
		})),
	setInventory: (nextValue) => set({ inventory: nextValue }),
	resetInventoryStore: () =>
		set({
			inventoryQuery: INITIAL_INVENTORY_QUERY,
			inventory: emptyResult<InventoryItem>(),
		}),
}));
