import { useRef, useImperativeHandle, forwardRef, useState, useMemo } from 'react'
import { View, ScrollView, TouchableOpacity } from 'react-native'

import Dialog, { type DialogType } from '@/components/common/Dialog'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import Text from '@/components/common/Text'
import { clipboardReadText, createStyle, tipDialog, toast } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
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

// 系统剪贴板只保留最后一次复制的内容，这里把每次读到的链接并进草稿，避免后一次覆盖前一次
const mergeDraft = (draft: string, incoming: string) => {
  const exists = new Set(extractScriptUrls(draft))
  const fresh = extractScriptUrls(incoming).filter(url => !exists.has(url))
  if (!fresh.length) return draft
  return draft ? `${draft}\n${fresh.join('\n')}` : fresh.join('\n')
}

export interface ScriptImportClipboardType {
  import: () => void
}

export default forwardRef<ScriptImportClipboardType, {}>((props, ref) => {
  const t = useI18n()
  const theme = useTheme()
  const dialogRef = useRef<DialogType>(null)
  const [visible, setVisible] = useState(false)
  const [draft, setDraft] = useState('')
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })

  const urls = useMemo(() => extractScriptUrls(draft), [draft])
  const remain = Math.max(MAX_SOURCE_COUNT - state.list.length, 0)
  const targets = useMemo(() => urls.slice(0, remain), [urls, remain])

  const handleStart = async() => {
    const clipboard = await clipboardReadText()
    const nextDraft = mergeDraft(draft, clipboard)
    if (!nextDraft) {
      void tipDialog({ message: t('user_api_clipboard_empty_tip'), btnText: t('ok') })
      return
    }
    if (remain < 1) {
      void tipDialog({ message: t('user_api_max_tip'), btnText: t('ok') })
      return
    }
    setDraft(nextDraft)
    setProgress({ done: 0, total: 0 })
    setImporting(false)
    // 弹窗已挂载时直接复用，否则等首次渲染后再打开
    if (visible) dialogRef.current?.setVisible(true)
    else {
      setVisible(true)
      requestAnimationFrame(() => {
        dialogRef.current?.setVisible(true)
      })
    }
  }

  useImperativeHandle(ref, () => ({
    import() {
      void handleStart()
    },
  }))

  const handleImport = async() => {
    if (importing) return
    if (!targets.length) {
      toast(t('user_api_clipboard_empty_tip'), 'long')
      return
    }
    setImporting(true)
    setProgress({ done: 0, total: targets.length })
    const { success, failed } = await handleImportScripts(targets, (done, total) => {
      setProgress({ done, total })
    })
    setImporting(false)
    setDraft('')
    dialogRef.current?.setVisible(false)
    toast(t('user_api_clipboard_result_tip', { success, failed }), 'long')
  }

  return (
    visible
      ? <Dialog ref={dialogRef} title={t('user_api_btn_import_clipboard')}>
          <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
            <Text size={12} style={styles.tip}>{t('user_api_clipboard_draft_tip')}</Text>
            <Input
              value={draft}
              onChangeText={setDraft}
              multiline
              textAlignVertical="top"
              placeholder={t('user_api_clipboard_draft_placeholder')}
              style={{ ...styles.textarea, backgroundColor: theme['c-primary-input-background'] }}
            />
            <View style={styles.infoRow}>
              <Text size={12}>{t('user_api_clipboard_confirm_tip', { count: targets.length })}</Text>
              <TouchableOpacity onPress={() => { setDraft('') }}>
                <Text size={12} color={theme['c-primary-font']}>{t('user_api_clipboard_clear')}</Text>
              </TouchableOpacity>
            </View>
            {urls.length > targets.length
              ? <Text size={12} style={styles.tip}>{t('user_api_clipboard_limit_tip', { count: targets.length })}</Text>
              : null}
            <View style={styles.urlList}>
              {targets.slice(0, 5).map(url => (
                <Text key={url} size={11} style={styles.urlItem} numberOfLines={1} ellipsizeMode="middle">{shortUrl(url)}</Text>
              ))}
              {targets.length > 5 ? <Text size={11} style={styles.urlItem}>…</Text> : null}
            </View>
          </ScrollView>
          <View style={styles.btns}>
            <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={() => { dialogRef.current?.setVisible(false) }}>
              <Text size={14} color={theme['c-button-font']}>{t('cancel')}</Text>
            </Button>
            <Button
              style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }}
              disabled={importing || !targets.length}
              onPress={() => { void handleImport() }}
            >
              <Text size={14} color={theme['c-button-font']}>
                {importing ? t('user_api_clipboard_importing', progress) : t('user_api_btn_import_clipboard')}
              </Text>
            </Button>
          </View>
        </Dialog>
      : null
  )
})


const styles = createStyle({
  content: {
    flexGrow: 0,
    flexShrink: 1,
    flexDirection: 'column',
    paddingHorizontal: 12,
    paddingTop: 10,
    minWidth: 280,
  },
  tip: {
    marginBottom: 8,
    opacity: 0.75,
  },
  textarea: {
    height: 108,
    borderRadius: 4,
    paddingTop: 6,
    paddingBottom: 6,
    textAlignVertical: 'top',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  urlList: {
    marginTop: 8,
    flexDirection: 'column',
    gap: 3,
  },
  urlItem: {
    opacity: 0.7,
  },
  btns: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingTop: 12,
    paddingBottom: 12,
    paddingLeft: 12,
  },
  btn: {
    flex: 1,
    padding: 9,
    alignItems: 'center',
    borderRadius: 4,
    marginRight: 12,
  },
})
