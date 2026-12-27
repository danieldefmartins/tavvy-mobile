/** One quiet set of colours for every eCard screen, light and dark. */
export const ecardColors = (isDark: boolean) => isDark
  ? { bg: '#121017', panel: '#1D1A26', soft: '#2B2636', text: '#F5F3F7', muted: '#B8B1C3', accent: '#8D48B8', tint: '#33243F', link: '#D3A4EE', bad: '#FCA5A5', live: '#4ADE80' }
  : { bg: '#F6F5F8', panel: '#FFFFFF', soft: '#F3F2F6', text: '#202124', muted: '#5F6673', accent: '#6C2496', tint: '#F1E7F7', link: '#6C2496', bad: '#B42318', live: '#1F9D55' };
export type ECardColors = ReturnType<typeof ecardColors>;
