import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getTranslation, type TranslationKey } from '@/constants/translations';
import {
  type AppLanguage,
  getLanguage as loadSavedLanguage,
  setLanguage as persistLanguage,
} from '@/lib/customerPrefs';

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => Promise<void>;
  t: (key: TranslationKey) => string;
  languageLabel: string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

const LANGUAGE_DISPLAY: Record<AppLanguage, string> = {
  en: 'English',
  si: 'සිංහල',
  ta: 'தமிழ்',
};

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>('en');

  useEffect(() => {
    void loadSavedLanguage().then((saved) => {
      setLanguageState(saved);
    });
  }, []);

  const setLanguage = useCallback(async (next: AppLanguage) => {
    setLanguageState(next);
    await persistLanguage(next);
  }, []);

  const t = useCallback(
    (key: TranslationKey) => getTranslation(language, key),
    [language]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      t,
      languageLabel: LANGUAGE_DISPLAY[language],
    }),
    [language, setLanguage, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider.');
  }
  return ctx;
}
