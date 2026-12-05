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

// 按每个 http(s) 出现的位置切段，换行、中文标点、甚至两条链接直接粘连都能切开
const urlSegmentRe = /(?=https?:\/\/)/i
const urlBodyRe = /^https?:\/\/[^\s"'<>`，。；、！？）】」》]+/i
// 链接末尾可能粘着英文标点，去掉避免请求 404
const trailingPunctuationRe = /[.,;:!?)\]}>'"]+$/

export const extractScriptUrls = (text: string) => {
  const urls: string[] = []
  for (const segment of text.split(urlSegmentRe)) {
    const match = urlBodyRe.exec(segment.trim())
    if (!match) continue
    const url = match[0].replace(trailingPunctuationRe, '')
    // 过滤只有协议头的残片
    if (url.length > 8) urls.push(url)
  }
  return [...new Set(urls)]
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

