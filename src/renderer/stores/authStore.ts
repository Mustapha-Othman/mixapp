import { create } from "zustand";
import type { AuthSession, AuthUser, UserRole } from "../../types/database";

type StateUpdater<T> = T | ((previous: T) => T);

const withUpdater = <T,>(nextValue: StateUpdater<T>, previous: T): T =>
	typeof nextValue === "function"
		? (nextValue as (value: T) => T)(previous)
		: nextValue;

type LoginForm = {
	username: string;
	password: string;
};

type AuthUserForm = {
	username: string;
	displayName: string;
	password: string;
	role: UserRole;
};

type PasswordChangeForm = {
	currentPassword: string;
	nextPassword: string;
};

export type AuthStoreState = {
	authSession: AuthSession;
	authUsers: AuthUser[];
	loginForm: LoginForm;
	authUserForm: AuthUserForm;
	passwordChangeForm: PasswordChangeForm;
	setAuthSession: (nextValue: StateUpdater<AuthSession>) => void;
	setAuthUsers: (nextValue: StateUpdater<AuthUser[]>) => void;
	setLoginForm: (nextValue: StateUpdater<LoginForm>) => void;
	setAuthUserForm: (nextValue: StateUpdater<AuthUserForm>) => void;
	setPasswordChangeForm: (nextValue: StateUpdater<PasswordChangeForm>) => void;
	resetAuthStore: () => void;
};

export const useAuthStore = create<AuthStoreState>((set) => ({
	authSession: {
		authenticated: false,
		user: null,
	},
	authUsers: [],
	loginForm: { username: "", password: "" },
	authUserForm: {
		username: "",
		displayName: "",
		password: "",
		role: "CASHIER",
	},
	passwordChangeForm: {
		currentPassword: "",
		nextPassword: "",
	},
	setAuthSession: (nextValue) =>
		set((state) => ({ authSession: withUpdater(nextValue, state.authSession) })),
	setAuthUsers: (nextValue) =>
		set((state) => ({ authUsers: withUpdater(nextValue, state.authUsers) })),
	setLoginForm: (nextValue) =>
		set((state) => ({ loginForm: withUpdater(nextValue, state.loginForm) })),
	setAuthUserForm: (nextValue) =>
		set((state) => ({ authUserForm: withUpdater(nextValue, state.authUserForm) })),
	setPasswordChangeForm: (nextValue) =>
		set((state) => ({
			passwordChangeForm: withUpdater(nextValue, state.passwordChangeForm),
		})),
	resetAuthStore: () =>
		set({
			authSession: {
				authenticated: false,
				user: null,
			},
			authUsers: [],
			loginForm: { username: "", password: "" },
			authUserForm: {
				username: "",
				displayName: "",
				password: "",
				role: "CASHIER",
			},
			passwordChangeForm: {
				currentPassword: "",
				nextPassword: "",
			},
		}),
}));
