import { useRef, useImperativeHandle, forwardRef, useState, useMemo, useEffect } from 'react'
import { View, ScrollView, TouchableOpacity, AppState } from 'react-native'

import Dialog, { type DialogType } from '@/components/common/Dialog'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import Text from '@/components/common/Text'
import { clipboardReadText, createStyle, toast } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { state as userApiState } from '@/store/userApi'
import { onClipboardChanged, startClipboardWatch, stopClipboardWatch } from '@/utils/nativeModules/clipboard'
import { grantClipboardAccess, hasShizukuPermission, isShizukuAvailable, isShizukuInstalled, requestShizukuPermission } from '@/utils/nativeModules/shizuku'
import { log } from '@/utils/log'
import { extractScriptUrls, handleImportScripts } from './action'

// 与 user_api_max_tip 保持一致
const MAX_SOURCE_COUNT = 20

type Step = 'intro' | 'mode' | 'run'
type Mode = 'shizuku' | 'free'

// 链接太长会撑破弹窗，只留尾部用于辨认
const shortUrl = (url: string) => {
  const text = url.replace(/^https?:\/\//i, '')
  return text.length > 40 ? '…' + text.slice(-40) : text
}

// 系统剪贴板只保留最后一条，每次读到的链接并进草稿，避免后一次覆盖前一次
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
  const [step, setStep] = useState<Step>('intro')
  const [mode, setMode] = useState<Mode>('free')
  const [chosen, setChosen] = useState(false)
  const [preparing, setPreparing] = useState(false)
  const [draft, setDraft] = useState('')
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })

  const urls = useMemo(() => extractScriptUrls(draft), [draft])
  const remain = Math.max(MAX_SOURCE_COUNT - userApiState.list.length, 0)
  const targets = useMemo(() => urls.slice(0, remain), [urls, remain])

  const collect = async() => {
    const text = await clipboardReadText()
    setDraft(prev => mergeDraft(prev, text))
  }

  const openDialog = () => {
    setProgress({ done: 0, total: 0 })
    setImporting(false)
    if (visible) dialogRef.current?.setVisible(true)
    else {
      setVisible(true)
      requestAnimationFrame(() => {
        dialogRef.current?.setVisible(true)
      })
    }
  }

  const handleStart = () => {
    if (remain < 1) {
      toast(t('user_api_max_tip'), 'long')
      return
    }
    setStep(chosen ? 'run' : 'intro')
    openDialog()
  }

  useImperativeHandle(ref, () => ({
    import() {
      handleStart()
    },
  }))

  // Shizuku 模式下由原生监听推送每次复制的内容，后台也能收到
  useEffect(() => {
    if (!visible || step != 'run' || mode != 'shizuku') return
    void startClipboardWatch()
    const subscription = onClipboardChanged(texts => {
      setDraft(prev => mergeDraft(prev, texts.join('\n')))
    })
    return () => {
      subscription?.remove()
      void stopClipboardWatch()
    }
  }, [visible, step, mode])

  // 免权限模式只能在回到前台时补读一次
  useEffect(() => {
    if (!visible || step != 'run' || mode != 'free') return
    const subscription = AppState.addEventListener('change', (next) => {
      if (next != 'active') return
      void collect()
    })
    return () => {
      subscription.remove()
    }
  }, [visible, step, mode])

  const chooseFree = async() => {
    setMode('free')
    setChosen(true)
    setStep('run')
    await collect()
  }

  const chooseShizuku = async() => {
    setPreparing(true)
    try {
      if (!await isShizukuAvailable()) {
        // 装了但服务没启动时 binder 收不到，提示要和“没装”分开，否则用户会以为识别错了
        toast(
          await isShizukuInstalled()
            ? t('user_api_clipboard_shizuku_not_running')
            : t('user_api_clipboard_shizuku_unavailable'),
          'long',
        )
        return
      }
      let granted = await hasShizukuPermission()
      if (!granted) granted = await requestShizukuPermission()
      if (!granted) {
        toast(t('user_api_clipboard_shizuku_denied'), 'long')
        return
      }
      const output = await grantClipboardAccess()
      log.info('[clipboard] grant output: ' + output)
      setMode('shizuku')
      setChosen(true)
      setStep('run')
    } catch (error: any) {
      log.error(error?.stack ?? String(error))
      toast(t('user_api_clipboard_shizuku_denied'), 'long')
    } finally {
      setPreparing(false)
    }
  }

  const handleImport = async() => {
    if (importing || !targets.length) {
      if (!targets.length) toast(t('user_api_clipboard_empty_tip'), 'long')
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

  const closeDialog = () => {
    dialogRef.current?.setVisible(false)
  }

  return (
    visible
      ? <Dialog ref={dialogRef} title={t('user_api_btn_import_clipboard')} onHide={() => { void stopClipboardWatch() }}>
          {
            step == 'intro'
              ? <View style={styles.panel}>
                  <Text size={13} style={styles.desc}>{t('user_api_clipboard_watch_intro')}</Text>
                </View>
              : step == 'mode'
                ? <ScrollView style={styles.panel} keyboardShouldPersistTaps="handled">
                    <Text size={13} style={styles.groupTitle}>{t('user_api_clipboard_mode_title')}</Text>
                    <TouchableOpacity
                      style={{ ...styles.modeCard, borderColor: theme['c-primary-font'], backgroundColor: theme['c-primary-light-400-alpha-700'] }}
                      onPress={() => { void chooseShizuku() }}
                      disabled={preparing}
                    >
                      <Text size={14} color={theme['c-primary-font']}>{t('user_api_clipboard_mode_shizuku')}</Text>
                      <Text size={11} style={styles.modeDesc}>{t('user_api_clipboard_mode_shizuku_desc')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={{ ...styles.modeCard, borderColor: theme['c-primary-light-100-alpha-900'], backgroundColor: theme['c-primary-light-400-alpha-700'] }}
                      onPress={() => { void chooseFree() }}
                      disabled={preparing}
                    >
                      <Text size={14} color={theme['c-primary-font']}>{t('user_api_clipboard_mode_free')}</Text>
                      <Text size={11} style={styles.modeDesc}>{t('user_api_clipboard_mode_free_desc')}</Text>
                    </TouchableOpacity>
                    {preparing ? <Text size={12} style={styles.desc}>{t('user_api_clipboard_preparing')}</Text> : null}
                  </ScrollView>
                : <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
                    <Text size={12} style={styles.watchTip}>
                      {mode == 'shizuku' ? t('user_api_clipboard_shizuku_running') : t('user_api_clipboard_watch_running')}
                    </Text>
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
                      ? <Text size={12} style={styles.watchTip}>{t('user_api_clipboard_limit_tip', { count: targets.length })}</Text>
                      : null}
                    <View style={styles.urlList}>
                      {targets.slice(0, 5).map(url => (
                        <Text key={url} size={11} style={styles.urlItem} numberOfLines={1} ellipsizeMode="middle">{shortUrl(url)}</Text>
                      ))}
                      {targets.length > 5 ? <Text size={11} style={styles.urlItem}>…</Text> : null}
                    </View>
                  </ScrollView>
          }
          <View style={styles.btns}>
            {
              step == 'intro'
                ? <>
                    <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={closeDialog}>
                      <Text size={14} color={theme['c-button-font']}>{t('user_api_clipboard_watch_deny')}</Text>
                    </Button>
                    <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={() => { setStep('mode') }}>
                      <Text size={14} color={theme['c-button-font']}>{t('user_api_clipboard_watch_agree')}</Text>
                    </Button>
                  </>
                : step == 'mode'
                  ? <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={closeDialog}>
                      <Text size={14} color={theme['c-button-font']}>{t('cancel')}</Text>
                    </Button>
                  : <>
                      <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={closeDialog}>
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
                    </>
            }
          </View>
        </Dialog>
      : null
  )
})


const styles = createStyle({
  panel: {
    flexGrow: 0,
    flexShrink: 1,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 4,
    minWidth: 280,
    maxWidth: 340,
  },
  content: {
    flexGrow: 0,
    flexShrink: 1,
    flexDirection: 'column',
    paddingHorizontal: 12,
    paddingTop: 10,
    minWidth: 280,
  },
  desc: {
    lineHeight: 20,
  },
  groupTitle: {
    marginBottom: 10,
    opacity: 0.8,
  },
  modeCard: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    marginBottom: 10,
  },
  modeDesc: {
    marginTop: 6,
    lineHeight: 17,
    opacity: 0.8,
  },
  watchTip: {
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
    marginBottom: 8,
  },
  urlList: {
    marginTop: 4,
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
