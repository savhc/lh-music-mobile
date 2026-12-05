import { NativeModules } from 'react-native'

const LhClipboard = NativeModules.LhClipboard as { getTexts: () => Promise<string[]> } | undefined

/**
 * 读取剪贴板全部文本条目
 * 第三方库只给第一条 item，这里走自建模块拿全；旧安装包没有该模块则返回空数组供调用方回退
 */
export const getClipboardTexts = async(): Promise<string[]> => {
  if (!LhClipboard) return []
  return LhClipboard.getTexts()
}
