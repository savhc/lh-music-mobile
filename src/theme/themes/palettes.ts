import { hexToOklch, oklchToHex } from './colorSpace'

export type PaletteMode = 'md3' | 'monet'

export interface SeedScheme {
  primary: string
  font: string
  appBackground: string
  mainBackground: string
  badgePrimary: string
  badgeSecondary: string
  badgeTertiary: string
}

// Material 3 官方 tonal palette 代表色，仅作为选色种子
export const MD3_SEEDS = [
  { name: '红', color: '#B3261E' },
  { name: '橙', color: '#8B5000' },
  { name: '琥珀', color: '#6C5D00' },
  { name: '浅绿', color: '#3B6939' },
  { name: '绿', color: '#146C2E' },
  { name: '青', color: '#006A6A' },
  { name: '湖蓝', color: '#00639B' },
  { name: '蓝', color: '#0061A4' },
  { name: '靛蓝', color: '#4355B9' },
  { name: '紫', color: '#6750A4' },
  { name: '粉', color: '#984061' },
  { name: '棕', color: '#74564E' },
] as const

export const SWATCH_TONES = [20, 35, 50, 65, 80, 92]

const toneColor = (seed: { l: number, c: number, h: number }, toneValue: number, chromaScale: number, hueShift = 0) => {
  // 明度两端压低彩度，否则亮部会荧光、暗部会糊成一片
  const falloff = 1 - Math.abs(toneValue / 100 - 0.5) * 0.8
  return oklchToHex({
    l: toneValue / 100,
    c: Math.max(0, seed.c * chromaScale * falloff),
    h: (seed.h + hueShift + 360) % 360,
  })
}

export const buildSwatches = (seedHex: string, tones: number[] = SWATCH_TONES) => {
  const seed = hexToOklch(seedHex)
  return tones.map(tone => toneColor(seed, tone, 1))
}

export const buildSchemeFromSeed = (seedHex: string, isDark: boolean, mode: PaletteMode = 'md3'): SeedScheme => {
  const seed = hexToOklch(seedHex)
  const boost = mode == 'monet' ? 1.15 : 1
  const primary = toneColor(seed, isDark ? 80 : 40, boost)
  return {
    primary,
    // 字体与背景保持低彩度，主题色只留给主色与徽章
    font: toneColor(seed, isDark ? 92 : 8, 0.04),
    appBackground: toneColor(seed, isDark ? 6 : 99, 0.08),
    mainBackground: toneColor(seed, isDark ? 12 : 97, 0.05),
    badgePrimary: primary,
    badgeSecondary: toneColor(seed, isDark ? 65 : 55, 1.1, 45),
    badgeTertiary: toneColor(seed, isDark ? 55 : 70, 0.9, -45),
  }
}
