import { alphaColor, parseColor, shadeColor, toRgb } from './colorSpace'
import { existsFile, mkdir, moveFile, privateStorageDirectoryPath, unlink } from '@/utils/fs'

const normalizeColor = (color: string) => toRgb(parseColor(color) ?? { r: 0, g: 0, b: 0, a: 1 })

const createFontColors = (fontColor: string, isDark: boolean) => {
  const base = normalizeColor(fontColor)
  const colors: Record<string, string> = { 'c-1000': base }
  if (isDark) {
    let preColor = base
    for (let i = 1; i < 21; i += 1) {
      preColor = shadeColor(preColor, -0.05)
      colors[`c-${String(1000 - 50 * i).padStart(3, '0')}`] = preColor
    }
  } else {
    for (let i = 1; i < 21; i += 1) {
      colors[`c-${String(1000 - 50 * i).padStart(3, '0')}`] = shadeColor(base, 0.05 * i)
    }
  }
  return colors
}

/**
 * 由主色与字体色生成完整色阶，等价于构建期的 createThemes.js 算法
 * 自定义主题在运行期创建，无法等构建脚本生成，所以这里重实现一份
 */
export const createThemeColors = (primaryColor: string, fontColor: string, isDark: boolean): LH.ThemeColors => {
  const base = normalizeColor(primaryColor)
  const colors: Record<string, string> = { 'c-primary': base }

  let preColor = base
  for (let i = 1; i < 11; i += 1) {
    preColor = shadeColor(preColor, isDark ? 0.2 : -0.1)
    colors[`c-primary-dark-${i * 100}`] = preColor
    for (let j = 1; j < 10; j += 1) {
      colors[`c-primary-dark-${i * 100}-alpha-${j * 100}`] = alphaColor(preColor, 0.1 * j)
      colors[`c-primary-alpha-${j * 100}`] = alphaColor(base, 0.1 * j)
    }
  }

  preColor = base
  for (let i = 1; i < 10; i += 1) {
    preColor = shadeColor(preColor, isDark ? -0.1 : 0.2)
    colors[`c-primary-light-${i * 100}`] = preColor
    for (let j = 1; j < 10; j += 1) {
      colors[`c-primary-light-${i * 100}-alpha-${j * 100}`] = alphaColor(preColor, 0.1 * j)
    }
  }

  preColor = shadeColor(preColor, isDark ? -0.35 : 1)
  colors['c-primary-light-1000'] = preColor
  for (let j = 1; j < 10; j += 1) {
    colors[`c-primary-light-1000-alpha-${j * 100}`] = alphaColor(preColor, 0.1 * j)
  }

  colors['c-theme'] = isDark ? colors['c-primary-light-900'] : base

  return {
    ...colors,
    ...createFontColors(fontColor, isDark),
  } as unknown as LH.ThemeColors
}

export interface CustomThemeConfig {
  id: string
  name: string
  isDark: boolean
  primary: string
  font: string
  appBackground: string
  mainBackground: string
  badgePrimary: string
  badgeSecondary: string
  badgeTertiary: string
  bgImage: string
}

export const createCustomTheme = (config: CustomThemeConfig): LH.Theme => ({
  id: config.id,
  name: config.name,
  isDark: config.isDark,
  isCustom: true,
  config: {
    themeColors: createThemeColors(config.primary, config.font, config.isDark),
    extInfo: {
      'c-app-background': config.appBackground,
      'c-main-background': config.mainBackground,
      'bg-image': config.bgImage,
      'bg-image-position': 'center',
      'bg-image-size': 'cover',
      'c-badge-primary': config.badgePrimary,
      'c-badge-secondary': config.badgeSecondary,
      'c-badge-tertiary': config.badgeTertiary,
    },
  },
})

const themeImagesDirectory = privateStorageDirectoryPath + '/theme_images'

/**
 * 背景图存的是文件名或网络地址，渲染前统一解析成可直接加载的路径
 * 主题应用后 extInfo 会被改写成绝对路径，这里要能识别已经拼过的情况
 */
export const resolveThemeImagePath = (bgImage: string) => {
  if (!bgImage) return ''
  if (/^https?:\/\//.test(bgImage) || bgImage.startsWith(themeImagesDirectory + '/')) return bgImage
  return `${themeImagesDirectory}/${bgImage}`
}

export const toThemeImageName = (bgImage: string) => {
  const prefix = themeImagesDirectory + '/'
  return bgImage.startsWith(prefix) ? bgImage.slice(prefix.length) : bgImage
}

/**
 * RN 的 Image 只认带 scheme 的路径，裸绝对路径（/data/...）会静默加载失败，
 * 这也是主题背景图一直显示不出来的原因
 */
export const toImageUri = (path: string) => {
  if (!path) return ''
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(path) ? path : `file://${path}`
}

/**
 * 把选中的图片搬进主题目录，move 会消耗临时文件，正好省掉清理
 * @returns 保存在主题目录下的文件名
 */
export const saveThemeImage = async(sourcePath: string, ext: string) => {
  if (!await existsFile(themeImagesDirectory)) await mkdir(themeImagesDirectory)
  const fileName = `custom_${Date.now()}.${ext}`
  await moveFile(sourcePath, `${themeImagesDirectory}/${fileName}`)
  return fileName
}

export const removeThemeImage = async(fileName: string) => {
  if (!fileName || !await existsFile(`${themeImagesDirectory}/${fileName}`)) return
  await unlink(`${themeImagesDirectory}/${fileName}`)
}
