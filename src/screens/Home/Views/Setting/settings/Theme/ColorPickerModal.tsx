import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { View, ScrollView, TouchableOpacity } from 'react-native'

import Dialog, { type DialogType } from '@/components/common/Dialog'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import Text from '@/components/common/Text'
import { createStyle, toast } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { MD3_SEEDS, buildSwatches } from '@/theme/themes/palettes'
import { parseColor, toCssColor } from '@/theme/themes/colorSpace'

export interface ColorPickerType {
  show: (title: string, value: string, onChange: (color: string) => void) => void
}

// 每个色相给四档明度，粗挑够用又不至于铺满整屏
const TONES = [30, 50, 70, 90]

export default forwardRef<ColorPickerType, {}>((props, ref) => {
  const t = useI18n()
  const theme = useTheme()
  const dialogRef = useRef<DialogType>(null)
  const onChangeRef = useRef<((color: string) => void) | null>(null)
  const [visible, setVisible] = useState(false)
  const [title, setTitle] = useState('')
  const [value, setValue] = useState('#FFFFFF')
  const [text, setText] = useState('#FFFFFF')

  const swatches = useMemo(() => MD3_SEEDS.flatMap(seed => buildSwatches(seed.color, TONES)), [])
  const grays = useMemo(() => buildSwatches('#9E9E9E', [0, 15, 30, 45, 60, 75, 90, 100]), [])

  const handleSelect = (color: string) => {
    const parsed = parseColor(color)
    if (!parsed) {
      toast(t('theme_color_invalid_tip'), 'long')
      return
    }
    const picked = toCssColor(parsed)
    setValue(picked)
    setText(picked)
    onChangeRef.current?.(picked)
    dialogRef.current?.setVisible(false)
  }

  useImperativeHandle(ref, () => ({
    show(title, value, onChange) {
      onChangeRef.current = onChange
      const color = toCssColor(parseColor(value) ?? { r: 255, g: 255, b: 255, a: 1 })
      setTitle(title)
      setValue(color)
      setText(color)
      if (visible) dialogRef.current?.setVisible(true)
      else {
        setVisible(true)
        requestAnimationFrame(() => dialogRef.current?.setVisible(true))
      }
    },
  }))

  return (
    visible
      ? <Dialog ref={dialogRef} title={title}>
          <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.previewRow}>
              <View style={{ ...styles.preview, backgroundColor: value }} />
              <Text size={13}>{value}</Text>
            </View>
            <Text size={12} style={styles.sectionTitle}>{t('theme_color_palette')}</Text>
            <View style={styles.grid}>
              {swatches.map(color => (
                <TouchableOpacity key={color} onPress={() => { handleSelect(color) }} style={{ ...styles.swatch, backgroundColor: color }} />
              ))}
            </View>
            <View style={styles.grid}>
              {grays.map(color => (
                <TouchableOpacity key={color} onPress={() => { handleSelect(color) }} style={{ ...styles.swatch, backgroundColor: color }} />
              ))}
            </View>
            <View style={styles.hexRow}>
              <Input
                value={text}
                onChangeText={setText}
                autoCapitalize="characters"
                style={{ ...styles.hexInput, backgroundColor: theme['c-primary-input-background'] }}
              />
              <Button style={{ ...styles.hexBtn, backgroundColor: theme['c-button-background'] }} onPress={() => { handleSelect(text) }}>
                <Text size={13} color={theme['c-button-font']}>{t('confirm')}</Text>
              </Button>
            </View>
          </ScrollView>
        </Dialog>
      : null
  )
})

const styles = createStyle({
  content: {
    flexShrink: 1,
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    marginBottom: 6,
  },
  preview: {
    width: 28,
    height: 28,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(128,128,128,0.5)',
  },
  sectionTitle: {
    marginTop: 6,
    marginBottom: 6,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  hexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  hexInput: {
    flexGrow: 1,
    flexShrink: 1,
    borderRadius: 4,
  },
  hexBtn: {
    paddingTop: 8,
    paddingBottom: 8,
    paddingLeft: 14,
    paddingRight: 14,
    borderRadius: 4,
    alignItems: 'center',
  },
})
