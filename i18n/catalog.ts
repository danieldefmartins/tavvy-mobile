/** Loaded only for the language in use. */
export const CATALOG_COPY: Record<string, (() => Record<string, string>) | undefined> = {
  ar: () => require('./locales/ar/catalog.json'),
  de: () => require('./locales/de/catalog.json'),
  es: () => require('./locales/es/catalog.json'),
  fr: () => require('./locales/fr/catalog.json'),
  hi: () => require('./locales/hi/catalog.json'),
  id: () => require('./locales/id/catalog.json'),
  it: () => require('./locales/it/catalog.json'),
  ja: () => require('./locales/ja/catalog.json'),
  ko: () => require('./locales/ko/catalog.json'),
  nl: () => require('./locales/nl/catalog.json'),
  pt: () => require('./locales/pt/catalog.json'),
  ru: () => require('./locales/ru/catalog.json'),
  th: () => require('./locales/th/catalog.json'),
  tr: () => require('./locales/tr/catalog.json'),
  vi: () => require('./locales/vi/catalog.json'),
  zh: () => require('./locales/zh/catalog.json'),
};
