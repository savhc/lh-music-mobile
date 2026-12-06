import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { View, ScrollView, TouchableOpacity } from 'react-native'

import Dialog, { type DialogType } from '@/components/common/Dialog'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import Text from '@/components/common/Text'
import CheckBox from '@/components/common/CheckBox'
import Image from '@/components/common/Image'
import { confirmDialog, createStyle, TEMP_FILE_PATH, toast } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { extname, selectFile } from '@/utils/fs'
import { log } from '@/utils/log'
import { MD3_SEEDS, buildSchemeFromSeed, type PaletteMode } from '@/theme/themes/palettes'
import { parseColor, toCssColor, withAlpha } from '@/theme/themes/colorSpace'
import { createCustomTheme, resolveThemeImagePath, saveThemeImage, toThemeImageName } from '@/theme/themes/runtime'
import { removeTheme, saveTheme } from '@/theme/themes'
import ColorPickerModal, { type ColorPickerType } from './ColorPickerModal'

interface FormState {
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

export interface ThemeEditorType {
  show: (theme?: LH.Theme) => void
}

interface ThemeEditorProps {
  onSaved: (theme: LH.Theme) => void
  onRemoved: (id: string) => void
}

const DEFAULT_SEED = '#6750A4'

// 背景色可能是半透明，转成 #RRGGBB 会把 alpha 丢掉，导致背景图被完全遮住
const safeColor = (value: string) => {
  const parsed = parseColor(value)
  return parsed ? toCssColor(parsed) : value
}

const createDefaultForm = (): FormState => ({
  id: '',
  name: '',
  isDark: false,
  ...buildSchemeFromSeed(DEFAULT_SEED, false),
  bgImage: '',
})

const formFromTheme = (theme: LH.Theme): FormState => {
  const colors = theme.config.themeColors as unknown as Record<string, string>
  const ext = theme.config.extInfo
  // 内置主题的背景色写成 var(c-xxx)，自定义主题存的是真实色值，两种都要能读
  const resolve = (value: string) => {
    const match = /^var\((.+)\)$/.exec(value)
    return match ? (colors[match[1]] ?? value) : value
  }
  // 应用中的主题背景图已被拼成绝对路径，编辑时要还原成文件名，否则会二次拼接
  const bgImage = toThemeImageName(ext['bg-image'])
  return {
    id: theme.id,
    name: theme.name,
    isDark: theme.isDark,
    primary: safeColor(colors['c-primary']),
    font: safeColor(colors['c-1000']),
    appBackground: safeColor(resolve(ext['c-app-background'])),
    mainBackground: safeColor(resolve(ext['c-main-background'])),
    badgePrimary: safeColor(resolve(ext['c-badge-primary'])),
    badgeSecondary: safeColor(resolve(ext['c-badge-secondary'])),
    badgeTertiary: safeColor(resolve(ext['c-badge-tertiary'])),
    bgImage,
  }
}

const ColorRow = ({ label, value, onPress }: { label: string, value: string, onPress: () => void }) => {
  const theme = useTheme()
  return (
    <TouchableOpacity style={styles.colorRow} activeOpacity={0.6} onPress={onPress}>
      <Text size={13}>{label}</Text>
      <View style={styles.colorValue}>
        <Text size={11} color={theme['c-font-label']}>{value}</Text>
        <View style={{ ...styles.swatch, backgroundColor: value }} />
      </View>
    </TouchableOpacity>
  )
}

export default forwardRef<ThemeEditorType, ThemeEditorProps>(({ onSaved, onRemoved }, ref) => {
  const t = useI18n()
  const theme = useTheme()
  const dialogRef = useRef<DialogType>(null)
  const colorPickerRef = useRef<ColorPickerType>(null)
  const [visible, setVisible] = useState(false)
  const [form, setForm] = useState<FormState>(createDefaultForm)

  useImperativeHandle(ref, () => ({
    show(theme) {
      setForm(theme ? formFromTheme(theme) : createDefaultForm())
      if (visible) dialogRef.current?.setVisible(true)
      else {
        setVisible(true)
        requestAnimationFrame(() => dialogRef.current?.setVisible(true))
      }
    },
  }))

  const updateField = (key: keyof FormState, value: string | boolean) => {
    setForm(prev => ({ ...prev, [key]: value }))
  }

  const applySeed = (seed: string, mode: PaletteMode = 'md3') => {
    setForm(prev => ({ ...prev, ...buildSchemeFromSeed(seed, prev.isDark, mode) }))
  }

  const handleToggleDark = (isDark: boolean) => {
    setForm(prev => ({ ...prev, isDark, ...buildSchemeFromSeed(prev.primary, isDark) }))
  }

  const openPicker = (key: keyof FormState) => {
    colorPickerRef.current?.show(t('theme_editor_color_title'), form[key] as string, color => {
      updateField(key, color)
    })
  }

  const handlePickImage = () => {
    void selectFile({
      extTypes: ['jpg', 'jpeg', 'png', 'webp'],
      toPath: TEMP_FILE_PATH,
    }).then(async file => {
      if (!file) return
      const fileName = await saveThemeImage(file.data, extname(file.name) || 'jpg')
      setForm(prev => ({
        ...prev,
        bgImage: fileName,
        // 背景色不透明白背景图就看不到，选图时顺手压到半透明
        mainBackground: withAlpha(prev.mainBackground, Math.min(parseColor(prev.mainBackground)?.a ?? 1, 0.88)),
      }))
    }).catch((error: any) => {
      log.warn('select theme image failed: ' + error.message)
      toast(t('theme_editor_pick_image_failed'), 'long')
    })
  }

  const previewUrl = resolveThemeImagePath(form.bgImage)

  const handleSave = async() => {
    // 手填背景色时可能是不透明值，有背景图就兜底压透明，否则保存完依旧看不到图
    const mainAlpha = parseColor(form.mainBackground)?.a ?? 1
    const mainBackground = form.bgImage && mainAlpha > 0.92
      ? withAlpha(form.mainBackground, 0.88)
      : form.mainBackground
    const result = createCustomTheme({
      id: form.id || `custom_${Date.now()}`,
      name: form.name.trim() || t('theme_editor_default_name'),
      isDark: form.isDark,
      primary: form.primary,
      font: form.font,
      appBackground: form.appBackground,
      mainBackground,
      badgePrimary: form.badgePrimary,
      badgeSecondary: form.badgeSecondary,
      badgeTertiary: form.badgeTertiary,
      bgImage: form.bgImage,
    })
    await saveTheme(result)
    dialogRef.current?.setVisible(false)
    toast(t('theme_editor_saved_tip'))
    onSaved(result)
  }

  const handleRemove = () => {
    void confirmDialog({ message: t('theme_editor_remove_tip', { name: form.name }) }).then(async confirm => {
      if (!confirm) return
      await removeTheme(form.id)
      dialogRef.current?.setVisible(false)
      onRemoved(form.id)
    })
  }

  return (
    visible
      ? <>
          <Dialog ref={dialogRef} title={form.id ? t('theme_editor_title_edit') : t('theme_editor_title_new')} height="78%">
            <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
              <View style={styles.nameRow}>
                <Text size={13}>{t('theme_editor_name')}</Text>
                <Input
                  value={form.name}
                  onChangeText={text => { updateField('name', text) }}
                  placeholder={t('theme_editor_default_name')}
                  style={{ ...styles.nameInput, backgroundColor: theme['c-primary-input-background'] }}
                />
              </View>

              <CheckBox check={form.isDark} label={t('theme_editor_dark')} onChange={handleToggleDark} />

              <Text size={12} style={styles.sectionTitle}>{t('theme_editor_seed_palette')}</Text>
              <View style={styles.grid}>
                {MD3_SEEDS.map(seed => (
                  <TouchableOpacity
                    key={seed.color}
                    style={{ ...styles.seedDot, backgroundColor: seed.color }}
                    onPress={() => { applySeed(seed.color) }}
                  />
                ))}
              </View>
              <Button style={{ ...styles.monetBtn, backgroundColor: theme['c-button-background'] }} onPress={() => { applySeed(form.primary, 'monet') }}>
                <Text size={12} color={theme['c-button-font']}>{t('theme_editor_monet_btn')}</Text>
              </Button>

              <ColorRow label={t('theme_editor_primary')} value={form.primary} onPress={() => { openPicker('primary') }} />
              <ColorRow label={t('theme_editor_font')} value={form.font} onPress={() => { openPicker('font') }} />
              <ColorRow label={t('theme_editor_app_background')} value={form.appBackground} onPress={() => { openPicker('appBackground') }} />
              <ColorRow label={t('theme_editor_main_background')} value={form.mainBackground} onPress={() => { openPicker('mainBackground') }} />
              <ColorRow label={t('theme_editor_badge_primary')} value={form.badgePrimary} onPress={() => { openPicker('badgePrimary') }} />
              <ColorRow label={t('theme_editor_badge_secondary')} value={form.badgeSecondary} onPress={() => { openPicker('badgeSecondary') }} />
              <ColorRow label={t('theme_editor_badge_tertiary')} value={form.badgeTertiary} onPress={() => { openPicker('badgeTertiary') }} />

              <Text size={12} style={styles.sectionTitle}>{t('theme_editor_bg_image')}</Text>
              <Text size={11} color={theme['c-500']} style={styles.sectionTip}>{t('theme_editor_bg_image_tip')}</Text>
              {previewUrl
                ? <View style={styles.previewRow}>
                    <Image url={previewUrl} style={styles.bgPreview} />
                    <TouchableOpacity onPress={() => { updateField('bgImage', '') }}>
                      <Text size={12} color={theme['c-primary-font']}>{t('theme_editor_bg_image_clear')}</Text>
                    </TouchableOpacity>
                  </View>
                : null}
              <View style={styles.bgBtns}>
                <Button style={{ ...styles.smallBtn, backgroundColor: theme['c-button-background'] }} onPress={handlePickImage}>
                  <Text size={12} color={theme['c-button-font']}>{t('theme_editor_bg_image_local')}</Text>
                </Button>
              </View>
              <Input
                value={form.bgImage}
                onChangeText={text => { updateField('bgImage', text.trim()) }}
                placeholder={t('theme_editor_bg_image_url')}
                style={{ ...styles.urlInput, backgroundColor: theme['c-primary-input-background'] }}
              />
            </ScrollView>
            <View style={styles.btns}>
              {form.id
                ? <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={handleRemove}>
                    <Text size={14} color={theme['c-button-font']}>{t('theme_editor_remove')}</Text>
                  </Button>
                : null}
              <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={() => { dialogRef.current?.setVisible(false) }}>
                <Text size={14} color={theme['c-button-font']}>{t('cancel')}</Text>
              </Button>
              <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={() => { void handleSave() }}>
                <Text size={14} color={theme['c-button-font']}>{t('confirm')}</Text>
              </Button>
            </View>
          </Dialog>
          <ColorPickerModal ref={colorPickerRef} />
        </>
      : null
  )
})

const styles = createStyle({
  content: {
    flexShrink: 1,
    paddingHorizontal: 12,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    marginBottom: 6,
  },
  nameInput: {
    flexGrow: 1,
    flexShrink: 1,
    borderRadius: 4,
  },
  sectionTitle: {
    marginTop: 12,
    marginBottom: 8,
  },
  sectionTip: {
    marginBottom: 8,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  seedDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  monetBtn: {
    marginTop: 10,
    paddingTop: 8,
    paddingBottom: 8,
    borderRadius: 4,
    alignItems: 'center',
  },
  colorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
  },
  colorValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  swatch: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(128,128,128,0.5)',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  bgPreview: {
    width: 84,
    height: 48,
    borderRadius: 4,
  },
  bgBtns: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  smallBtn: {
    paddingTop: 7,
    paddingBottom: 7,
    paddingLeft: 12,
    paddingRight: 12,
    borderRadius: 4,
    alignItems: 'center',
  },
  urlInput: {
    borderRadius: 4,
    marginBottom: 12,
  },
  btns: {
    flexDirection: 'row',
    justifyContent: 'center',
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
