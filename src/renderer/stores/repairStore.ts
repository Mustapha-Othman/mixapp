import { create } from "zustand";
import type { ApiListResult, RepairJob } from "../../types/database";

type SortOrder = "asc" | "desc";

export type RepairQueryState = {
	page: number;
	pageSize: number;
	search: string;
	status: string;
	priority: string;
	technicianId: string;
	paymentState: string;
	from: string;
	to: string;
	sortBy: string;
	sortOrder: SortOrder;
};

type StateUpdater<T> = T | ((previous: T) => T);

const emptyResult = <T,>(): ApiListResult<T> => ({
	rows: [],
	total: 0,
	page: 1,
	pageSize: 25,
	totalPages: 1,
});

export const INITIAL_REPAIR_QUERY: RepairQueryState = {
	page: 1,
	pageSize: 25,
	search: "",
	status: "",
	priority: "",
	technicianId: "",
	paymentState: "",
	from: "",
	to: "",
	sortBy: "receivedAt",
	sortOrder: "desc",
};

type RepairStoreState = {
	repairQuery: RepairQueryState;
	repairs: ApiListResult<RepairJob>;
	selectedRepairId: number | null;
	selectedRepair: RepairJob | null;
	setRepairQuery: (nextValue: StateUpdater<RepairQueryState>) => void;
	setRepairs: (nextValue: ApiListResult<RepairJob>) => void;
	setSelectedRepairId: (nextValue: number | null) => void;
	setSelectedRepair: (nextValue: StateUpdater<RepairJob | null>) => void;
	resetRepairStore: () => void;
};

export const useRepairStore = create<RepairStoreState>((set) => ({
	repairQuery: INITIAL_REPAIR_QUERY,
	repairs: emptyResult<RepairJob>(),
	selectedRepairId: null,
	selectedRepair: null,
	setRepairQuery: (nextValue) =>
		set((state) => ({
			repairQuery:
				typeof nextValue === "function"
					? nextValue(state.repairQuery)
					: nextValue,
		})),
	setRepairs: (nextValue) => set({ repairs: nextValue }),
	setSelectedRepairId: (nextValue) => set({ selectedRepairId: nextValue }),
	setSelectedRepair: (nextValue) =>
		set((state) => ({
			selectedRepair:
				typeof nextValue === "function"
					? nextValue(state.selectedRepair)
					: nextValue,
		})),
	resetRepairStore: () =>
		set({
			repairQuery: INITIAL_REPAIR_QUERY,
			repairs: emptyResult<RepairJob>(),
			selectedRepairId: null,
			selectedRepair: null,
		}),
}));
