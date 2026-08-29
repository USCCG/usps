import { createContext, useContext } from "react";
import { createLL, detectLocale, type Locale, type TranslationFunctions } from "./i18n";

export type I18nContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  LL: TranslationFunctions;
};

const initialLocale = detectLocale();

export const I18nContext = createContext<I18nContextValue>({
  locale: initialLocale,
  setLocale: () => undefined,
  LL: createLL(initialLocale),
});

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
