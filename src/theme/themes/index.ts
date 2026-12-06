/* eslint-disable @typescript-eslint/no-var-requires */
import { getUserTheme, saveUserTheme } from '@/utils/data'
import themes from '@/theme/themes/themes'
import settingState from '@/store/setting/state'
import themeState from '@/store/theme/state'
import { privateStorageDirectoryPath } from '@/utils/fs'
import { createThemeColors, resolveThemeImagePath, toImageUri, toThemeImageName } from './runtime'
import { parseColor, withAlpha } from './colorSpace'
import { type ImageSourcePropType } from 'react-native'

export const BG_IMAGES = {
  'china_ink.jpg': require('./images/china_ink.jpg') as ImageSourcePropType,
  'jqbg.jpg': require('./images/jqbg.jpg') as ImageSourcePropType,
  'landingMoon.png': require('./images/landingMoon2.png') as ImageSourcePropType,
  'myzcbg.jpg': require('./images/myzcbg.jpg') as ImageSourcePropType,
  'xnkl.png': require('./images/xnkl.png') as ImageSourcePropType,
} as const


let userThemes: LH.Theme[]
export const getAllThemes = async() => {
  // eslint-disable-next-line require-atomic-updates
  userThemes ??= await getUserTheme()
  return {
    themes,
    userThemes,
    dataPath: privateStorageDirectoryPath + '/theme_images',
  }
}

export const saveTheme = async(theme: LH.Theme) => {
  const targetTheme = userThemes.find(t => t.id === theme.id)
  if (targetTheme) Object.assign(targetTheme, theme)
  else userThemes.push(theme)
  await saveUserTheme(userThemes)
}

export const removeTheme = async(id: string) => {
  const index = userThemes.findIndex(t => t.id === id)
  if (index < 0) return
  userThemes.splice(index, 1)
  await saveUserTheme(userThemes)
}

export type LocalTheme = typeof themes[number]
type ColorsKey = keyof LH.Theme['config']['themeColors']
type ExtInfoKey = keyof LH.Theme['config']['extInfo']
const varColorRxp = /^var\((.+)\)$/
export const buildActiveThemeColors = (theme: LH.Theme): LH.ActiveTheme => {
  // 全部基于副本计算：直接改 theme.config.extInfo 会污染 userThemes 里的原始数据，
  // 背景图路径每次应用都会被再拼一次目录，最终彻底加载不出来
  const extInfo = { ...theme.config.extInfo }
  const hideBgImage = theme.isDark && settingState.setting['theme.hideBgDark']

  let bgImg: ImageSourcePropType | undefined
  if (theme.isCustom) {
    const raw = extInfo['bg-image']
    if (raw && !hideBgImage) {
      bgImg = { uri: toImageUri(resolveThemeImagePath(toThemeImageName(raw))) }
    }
  } else if (extInfo['bg-image'] && !hideBgImage) {
    bgImg = BG_IMAGES[extInfo['bg-image'] as keyof typeof BG_IMAGES]
  }

  const isOled = settingState.setting['theme.oledBlack']
  // OLED 下按暗色方向重算色阶：浅色主题的亮卡片压在纯黑底上会刺眼，也谈不上省电
  const themeColors = isOled
    ? createThemeColors(
      theme.config.themeColors['c-primary'],
      theme.isDark ? theme.config.themeColors['c-1000'] : 'rgb(229, 229, 229)',
      true,
    )
    : theme.config.themeColors

  for (const [k, v] of Object.entries(extInfo) as Array<[ExtInfoKey, LH.Theme['config']['extInfo'][ExtInfoKey]]>) {
    if (typeof v != 'string' || !v.startsWith('var(')) continue
    extInfo[k] = themeColors[v.replace(varColorRxp, '$1') as ColorsKey]
  }

  const active = {
    id: theme.id,
    name: theme.name,
    isDark: theme.isDark,
    ...themeColors,
    ...extInfo,
    'c-font': themeColors['c-850'],
    'c-font-label': themeColors['c-450'],
    'c-primary-font': themeColors['c-primary'],
    'c-primary-font-hover': themeColors['c-primary-alpha-300'],
    'c-primary-font-active': themeColors['c-primary-dark-100-alpha-200'],
    'c-primary-background': themeColors['c-primary-light-400-alpha-700'],
    'c-primary-background-hover': themeColors['c-primary-light-300-alpha-800'],
    'c-primary-background-active': themeColors['c-primary-light-100-alpha-800'],
    'c-primary-input-background': themeColors['c-primary-light-400-alpha-700'],
    'c-button-font': themeColors['c-primary-alpha-100'],
    'c-button-font-selected': themeColors['c-primary-dark-100-alpha-100'],
    'c-button-background': themeColors['c-primary-light-400-alpha-700'],
    'c-button-background-selected': themeColors['c-primary-alpha-600'],
    'c-button-background-hover': themeColors['c-primary-light-300-alpha-600'],
    'c-button-background-active': themeColors['c-primary-light-100-alpha-600'],
    'c-list-header-border-bottom': themeColors['c-primary-alpha-900'],
    'c-content-background': themeColors['c-primary-light-1000'],
    'c-border-background': themeColors['c-primary-light-100-alpha-700'],
    'bg-image': bgImg,
  } as unknown as LH.ActiveTheme

  if (bgImg) {
    // 主界面背景色不透明会把底下的背景图整个盖住。0.88 只透出 12%，图基本还是看不见，
    // 这里压到 0.58，既能让背景图明显，又不至于压不住文字
    const main = parseColor(active['c-main-background'])
    if (!main || main.a >= 0.9) active['c-main-background'] = withAlpha(active['c-main-background'], 0.58)
  }

  if (isOled) {
    // 黑像素不发光，背景真正压到 #000 才省电；顺带去掉背景图，否则黑底被图遮住
    const patch = active as unknown as Record<string, string | undefined>
    patch['c-app-background'] = 'rgb(0, 0, 0)'
    patch['c-main-background'] = 'rgb(0, 0, 0)'
    patch['c-content-background'] = 'rgb(0, 0, 0)'
    patch['c-primary-light-1000'] = 'rgb(0, 0, 0)'
    for (let i = 1; i < 10; i += 1) {
      patch[`c-primary-light-1000-alpha-${i * 100}`] = `rgba(0, 0, 0, ${(1 - i * 0.1).toFixed(2)})`
    }
    patch['bg-image'] = undefined
  }

  return active
}


// const copyTheme = (theme: LH.Theme): LH.Theme => {
//   return {
//     ...theme,
//     config: {
//       ...theme.config,
//       extInfo: { ...theme.config.extInfo },
//       themeColors: { ...theme.config.themeColors },
//     },
//   }
// }
// type IDS = LocalTheme['id']
export const getTheme = async() => {
  // fs.promises.readdir()
  const shouldUseDarkColors = themeState.shouldUseDarkColors
  // let themeId = settingState.setting['theme.id'] == 'auto'
  //   ? shouldUseDarkColors
  //     ? settingState.setting['theme.darkId']
  //     : settingState.setting['theme.lightId']
  //   // : 'china_ink'
  //   : settingState.setting['theme.id']
  let themeId = settingState.setting['common.isAutoTheme'] && shouldUseDarkColors
    ? 'black'
    : settingState.setting['theme.id']
  // themeId = 'naruto'
  // themeId = 'pink'
  // themeId = 'black'
  let theme: LocalTheme | LH.Theme | undefined = themes.find(theme => theme.id == themeId)
  if (!theme) {
    userThemes = await getUserTheme()
    theme = userThemes.find(theme => theme.id == themeId)
    if (!theme) {
      themeId = settingState.setting['theme.id'] == 'auto' && shouldUseDarkColors ? 'black' : 'green'
      theme = themes.find(theme => theme.id == themeId) as LH.Theme
    }
  }

  return theme
}
