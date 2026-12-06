import { NativeModules } from 'react-native'

interface ShizukuHelperType {
  isAvailable: () => Promise<boolean>
  isInstalled: () => Promise<boolean>
  checkPermission: () => Promise<boolean>
  requestPermission: () => Promise<boolean>
  grantClipboardAccess: () => Promise<string>
}

const ShizukuHelper = NativeModules.ShizukuHelper as ShizukuHelperType | undefined

// Shizuku 没装时服务不可用，所有调用都降级成 false，由调用方切到免权限模式
export const isShizukuAvailable = async() => ShizukuHelper ? await ShizukuHelper.isAvailable().catch(() => false) : false

// 区分“没装”和“装了但服务没启动”，两种情况的提示文案不一样
export const isShizukuInstalled = async() => ShizukuHelper ? await ShizukuHelper.isInstalled().catch(() => false) : false

export const hasShizukuPermission = async() => ShizukuHelper ? await ShizukuHelper.checkPermission().catch(() => false) : false

export const requestShizukuPermission = async() => ShizukuHelper ? await ShizukuHelper.requestPermission().catch(() => false) : false

/**
 * 放开本应用的剪贴板后台读取（appops READ_CLIPBOARD + 权限兜底）
 * @returns 命令输出，主要用于日志排查
 */
export const grantClipboardAccess = async() => ShizukuHelper ? await ShizukuHelper.grantClipboardAccess() : ''
