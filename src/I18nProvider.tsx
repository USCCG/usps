import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createLL, detectLocale, type Locale } from "./i18n";
import { I18nContext } from "./i18n-context";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(detectLocale);
  const value = useMemo(() => ({ locale, setLocale, LL: createLL(locale) }), [locale]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = value.LL.appTitle();
  }, [locale, value.LL]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
