import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { CATALOG_COPY } from '../i18n/catalog';
/** Names of services and categories, which come from the database in English. */
export function useCatalogCopy(): (english: string) => string {
  const { i18n } = useTranslation(), language = (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0];
  return useCallback((english: string) => CATALOG_COPY[language]?.()[english.toLowerCase()] || english, [language]);
}
