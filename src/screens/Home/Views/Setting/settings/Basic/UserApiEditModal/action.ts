import { importUserApi } from '@/core/userApi'
import { readFile } from '@/utils/fs'
import { log } from '@/utils/log'
import { httpFetch } from '@/utils/request'
import { toast } from '@/utils/tools'


export const handleImportScript = async(script: string) => {
  await importUserApi(script).then(() => {
    toast(global.i18n.t('user_api_import_success_tip'))
  }).catch((error: any) => {
    log.error(error.stack)
    toast(global.i18n.t('user_api_import_failed_tip', { message: error.message }), 'long')
  })
}

export const handleImportLocalFile = (path: string) => {
  // toast(global.i18n.t('setting_backup_part_import_list_tip_unzip'))
  void readFile(path).then(async script => {
    if (script == null) throw new Error('Read file failed')
    void handleImportScript(script)
  }).catch((error: any) => {
    toast(global.i18n.t('user_api_import_failed_tip', { message: error.message }), 'long')
  })
}

// 链接常被中文标点、引号或括号包裹，先按这些边界切开再取 http(s) 前缀
const scriptUrlRe = /https?:\/\/[^\s"'<>`，。；！、）】」》]+/g
// 链接末尾可能粘着英文标点，去掉避免请求 404
const trailingPunctuationRe = /[.,;:!?)\]}>'"]+$/

export const extractScriptUrls = (text: string) => {
  const urls = text.match(scriptUrlRe) ?? []
  return [...new Set(urls.map(url => url.replace(trailingPunctuationRe, '')))]
}

const fetchScript = async(url: string) => {
  const script = await httpFetch(url).promise.then(resp => resp.body) as string
  if (script.length > 9_000_000) throw new Error('Too large script')
  return script
}

export interface ImportScriptsResult {
  success: number
  failed: number
}

// 串行导入，避免同时拉取多个脚本拖慢主线程
export const handleImportScripts = async(urls: string[], onProgress?: (done: number, total: number) => void): Promise<ImportScriptsResult> => {
  let success = 0
  let failed = 0
  for (const [index, url] of urls.entries()) {
    try {
      await importUserApi(await fetchScript(url))
      success++
    } catch (error: any) {
      failed++
      log.error(error?.stack ?? String(error))
    }
    onProgress?.(index + 1, urls.length)
  }
  return { success, failed }
}

