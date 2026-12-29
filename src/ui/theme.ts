import { useApp } from '../store';

const light = {
  bg: '#F5F3EA', card: '#FFFFFF', sunken: '#ECE9DC', line: '#DEDACA',
  text: '#1D2A20', muted: '#5F6B5F',
  primary: '#2A6239', onPrimary: '#FFFFFF', primarySoft: '#DFEBDA',
  accent: '#B9791A', accentSoft: '#F8EBCF',
  good: '#2A6239', bad: '#B3372B', badSoft: '#F8E2DE',
  hero: '#214F2E', onHero: '#FFFFFF', heroMuted: '#C4D9BF',
};
export type Colors = typeof light;
const dark: Colors = {
  bg: '#121813', card: '#1D251E', sunken: '#283129', line: '#354036',
  text: '#EEF1E8', muted: '#A7B3A5',
  primary: '#8CC58A', onPrimary: '#10240F', primarySoft: '#2A3E2C',
  accent: '#E3AE52', accentSoft: '#40331A',
  good: '#8CC58A', bad: '#F0897C', badSoft: '#472722',
  hero: '#24442B', onHero: '#FFFFFF', heroMuted: '#B6CDB2',
};
export const palettes = { light, dark };
export const useColors = (): Colors => palettes[useApp().scheme];
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const;
export const radius = { s: 10, m: 16, l: 24 } as const;
