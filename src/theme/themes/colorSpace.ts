/**
 * OKLab / OKLCH 色彩空间工具
 * 主题取色要按 Material You 的思路从种子色推导整套配色，RGB 直接调明度会发灰，所以走感知均匀空间
 */

export interface Rgba {
  r: number
  g: number
  b: number
  a: number
}

export interface Oklch {
  l: number
  c: number
  h: number
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

const toLinear = (v: number) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
const fromLinear = (v: number) => v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055

export const parseColor = (color: string): Rgba | null => {
  const text = color.trim().toLowerCase()
  if (text.startsWith('#')) {
    const hex = text.slice(1)
    const full = hex.length == 3
      ? hex.split('').map(ch => ch + ch).join('')
      : hex.length == 4
        ? hex.split('').map(ch => ch + ch).join('')
        : hex
    if (full.length != 6 && full.length != 8) return null
    const num = parseInt(full.slice(0, 6), 16)
    if (Number.isNaN(num)) return null
    return {
      r: (num >> 16) & 0xff,
      g: (num >> 8) & 0xff,
      b: num & 0xff,
      a: full.length == 8 ? parseInt(full.slice(6), 16) / 255 : 1,
    }
  }
  const rgbMatch = /^rgba?\(([^)]+)\)$/.exec(text)
  if (!rgbMatch) return null
  const parts = rgbMatch[1].split(',').map(v => Number(v.trim()))
  if (parts.length < 3 || parts.some((v, i) => i < 3 && Number.isNaN(v))) return null
  return {
    r: clamp(parts[0], 0, 255),
    g: clamp(parts[1], 0, 255),
    b: clamp(parts[2], 0, 255),
    a: parts[3] == null ? 1 : clamp(parts[3], 0, 1),
  }
}

export const toHex = ({ r, g, b }: Rgba) => {
  const part = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')
  return `#${part(r)}${part(g)}${part(b)}`.toUpperCase()
}

export const toRgb = (color: Rgba) => `rgb(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)})`

/** 带透明度的 CSS 颜色，自定义主题编辑器读写背景色时不能被压成不透明 */
export const toCssColor = ({ r, g, b, a }: Rgba) => a >= 1
  ? toHex({ r, g, b, a })
  : `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a.toFixed(2)})`

/** 改透明度但保留色相，用于让背景图透出来 */
export const withAlpha = (color: string, alpha: number) => {
  const rgba = parseColor(color)
  if (!rgba) return color
  return `rgba(${Math.round(rgba.r)}, ${Math.round(rgba.g)}, ${Math.round(rgba.b)}, ${clamp(alpha, 0, 1).toFixed(2)})`
}

// 与旧主题色阶算法保持同一语义：p<0 向黑混合，p>0 向白混合
export const shadeColor = (color: string, p: number) => {
  const rgba = parseColor(color)
  if (!rgba) return color
  const toBlack = p < 0
  const mix = toBlack ? 0 : 255 * p
  const keep = toBlack ? 1 + p : 1 - p
  return toRgb({
    r: rgba.r * keep + mix,
    g: rgba.g * keep + mix,
    b: rgba.b * keep + mix,
    a: 1,
  })
}

// p 为 0.1~0.9 时输出对应透明度
export const alphaColor = (color: string, p: number) => {
  const rgba = parseColor(color)
  if (!rgba) return color
  const alpha = clamp(p < 0 ? rgba.a - (1 - rgba.a) * p : rgba.a * (1 - p), 0, 1)
  return `rgba(${Math.round(rgba.r)}, ${Math.round(rgba.g)}, ${Math.round(rgba.b)}, ${alpha.toFixed(2)})`
}

export const hexToOklch = (hex: string): Oklch => {
  const rgba = parseColor(hex) ?? { r: 0, g: 0, b: 0, a: 1 }
  const lr = toLinear(rgba.r / 255)
  const lg = toLinear(rgba.g / 255)
  const lb = toLinear(rgba.b / 255)

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb

  const l_ = Math.cbrt(l)
  const m_ = Math.cbrt(m)
  const s_ = Math.cbrt(s)

  const okL = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_
  const okA = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_
  const okB = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_

  const c = Math.sqrt(okA * okA + okB * okB)
  let h = Math.atan2(okB, okA) * 180 / Math.PI
  if (h < 0) h += 360
  return { l: okL, c, h }
}

export const oklchToHex = ({ l, c, h }: Oklch) => {
  const rad = h * Math.PI / 180
  const okA = c * Math.cos(rad)
  const okB = c * Math.sin(rad)

  const l_ = l + 0.3963377774 * okA + 0.2158037573 * okB
  const m_ = l - 0.1055613458 * okA - 0.0638541728 * okB
  const s_ = l - 0.0894841775 * okA - 1.2914855480 * okB

  const l3 = l_ * l_ * l_
  const m3 = m_ * m_ * m_
  const s3 = s_ * s_ * s_

  const lr = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3
  const lg = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3
  const lb = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3

  return toHex({
    r: clamp(fromLinear(lr), 0, 1) * 255,
    g: clamp(fromLinear(lg), 0, 1) * 255,
    b: clamp(fromLinear(lb), 0, 1) * 255,
    a: 1,
  })
}
