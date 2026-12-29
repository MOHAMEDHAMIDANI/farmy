import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import ar from './ar.json';
import fr from './fr.json';

export type Lang = 'fr' | 'ar';
export const isRTL = (lang: Lang) => lang === 'ar';

export function initI18n(lang: Lang) {
  if (i18n.isInitialized) return void i18n.changeLanguage(lang);
  i18n.use(initReactI18next).init({
    lng: lang, fallbackLng: 'fr', resources: { fr: { translation: fr }, ar: { translation: ar } },
    keySeparator: false, nsSeparator: false, interpolation: { escapeValue: false }, initAsync: false,
  });
}
export default i18n;

export type Translate = (key: string, vars?: object) => string;
/** useTranslation with a simple type: keys are checked by tests/i18n.test.ts. */
export function useT() {
  const { t, i18n: instance } = useTranslation();
  return { t: t as unknown as Translate, i18n: instance };
}
