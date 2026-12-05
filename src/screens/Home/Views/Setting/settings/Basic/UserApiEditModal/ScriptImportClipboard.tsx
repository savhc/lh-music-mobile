import { useRef, useImperativeHandle, forwardRef, useState } from 'react'
import ConfirmAlert, { type ConfirmAlertType } from '@/components/common/ConfirmAlert'
import Text from '@/components/common/Text'
import { View } from 'react-native'
import { clipboardReadText, createStyle, tipDialog, toast } from '@/utils/tools'
import { useI18n } from '@/lang'
import { state } from '@/store/userApi'
import { extractScriptUrls, handleImportScripts } from './action'

// 与 user_api_max_tip 保持一致
const MAX_SOURCE_COUNT = 20

// 链接太长会撑破弹窗，只留尾部用于辨认
const shortUrl = (url: string) => {
  const text = url.replace(/^https?:\/\//i, '')
  return text.length > 40 ? '…' + text.slice(-40) : text
}

export interface ScriptImportClipboardType {
  import: () => void
}

export default forwardRef<ScriptImportClipboardType, {}>((props, ref) => {
  const t = useI18n()
  const alertRef = useRef<ConfirmAlertType>(null)
  const [visible, setVisible] = useState(false)
  const [urls, setUrls] = useState<string[]>([])
  const [foundCount, setFoundCount] = useState(0)
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })

  const handleStart = async() => {
    const links = extractScriptUrls(await clipboardReadText())
    if (!links.length) {
      void tipDialog({ message: t('user_api_clipboard_empty_tip'), btnText: t('ok') })
      return
    }
    const remain = MAX_SOURCE_COUNT - state.list.length
    if (remain < 1) {
      void tipDialog({ message: t('user_api_max_tip'), btnText: t('ok') })
      return
    }
    setFoundCount(links.length)
    setUrls(links.slice(0, remain))
    setProgress({ done: 0, total: 0 })
    setImporting(false)
    // 弹窗已挂载时直接复用，否则等首次渲染后再打开
    if (visible) alertRef.current?.setVisible(true)
    else {
      setVisible(true)
      requestAnimationFrame(() => {
        alertRef.current?.setVisible(true)
      })
    }
  }

  useImperativeHandle(ref, () => ({
    import() {
      void handleStart()
    },
  }))

  const handleConfirm = async() => {
    if (importing) return
    setImporting(true)
    setProgress({ done: 0, total: urls.length })
    const { success, failed } = await handleImportScripts(urls, (done, total) => {
      setProgress({ done, total })
    })
    setImporting(false)
    alertRef.current?.setVisible(false)
    toast(t('user_api_clipboard_result_tip', { success, failed }), 'long')
  }

  return (
    visible
      ? <ConfirmAlert
          ref={alertRef}
          onConfirm={handleConfirm}
          disabledConfirm={importing}
          confirmText={importing
            ? t('user_api_clipboard_importing', progress)
            : t('user_api_btn_import_clipboard')}
        >
          <View style={styles.content}>
            <Text>{ t('user_api_clipboard_confirm_tip', { count: urls.length }) }</Text>
            <View style={styles.urlList}>
              {urls.slice(0, 5).map(url => (
                <Text key={url} size={11} style={styles.urlItem} numberOfLines={1} ellipsizeMode="middle">{shortUrl(url)}</Text>
              ))}
              {urls.length > 5 ? <Text size={11} style={styles.urlItem}>…</Text> : null}
            </View>
            { foundCount > urls.length
              ? <Text size={12} style={styles.limitTip}>{ t('user_api_clipboard_limit_tip', { count: urls.length }) }</Text>
              : null }
          </View>
        </ConfirmAlert>
      : null
  )
})


const styles = createStyle({
  content: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'column',
  },
  limitTip: {
    marginTop: 8,
  },
  urlList: {
    marginTop: 8,
    flexDirection: 'column',
    gap: 3,
  },
  urlItem: {
    opacity: 0.7,
  },
})
