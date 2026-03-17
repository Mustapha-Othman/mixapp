import { useMemo } from "react";
import { createTranslator } from "../../lib/lang";
import { useUiStore } from "../stores/uiStore";

export const useLang = () => {
	const uiLanguage = useUiStore((state) => state.uiLanguage);
	const t = useMemo(() => createTranslator(uiLanguage), [uiLanguage]);
	return { t, uiLanguage };
};

