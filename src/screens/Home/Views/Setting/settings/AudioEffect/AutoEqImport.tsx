import { memo } from 'react'
import { View } from 'react-native'

import Text from '@/components/common/Text'
import { updateSetting } from '@/core/common'
import { AUDIO_EFFECT_BAND_KEYS, autoEqTextToBands } from '@/core/audioEffect'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { readFile, selectFile } from '@/utils/fs'
import { createStyle, TEMP_FILE_PATH, toast } from '@/utils/tools'

import Button from '../../components/Button'

/**
 * 导入 AutoEq 导出的耳机校正曲线
 * 支持 ParametricEQ.txt（Filter 段）和 GraphicEQ.txt（频点串）两种官方格式
 */
export default memo(() => {
  const t = useI18n()
  const theme = useTheme()

  const handleImport = () => {
    void selectFile({
      extTypes: ['txt'],
      toPath: TEMP_FILE_PATH,
    }).then(async file => {
      if (!file) return
      const text = await readFile(file.data, 'utf8')
      const result = autoEqTextToBands(text)
      if (!result) {
        toast(t('setting_audio_effect_auto_eq_failed'), 'long')
        return
      }

      const update: Partial<LH.AppSetting> = { 'audioEffect.preset': 'custom' }
      result.bands.forEach((gain, index) => {
        update[AUDIO_EFFECT_BAND_KEYS[index]] = gain
      })
      // 曲线是提升型的时候必须压前级，否则叠加原前级直接削波
      update['audioEffect.preamp'] = Math.round(Math.min(0, result.preamp))
      updateSetting(update)
      toast(t('setting_audio_effect_auto_eq_applied'))
    }).catch((error: any) => {
      console.warn('导入 AutoEq 曲线失败', error)
      toast(t('setting_audio_effect_auto_eq_failed'), 'long')
    })
  }

  return (
    <View style={styles.content}>
      <Button onPress={handleImport}>{t('setting_audio_effect_auto_eq')}</Button>
      <Text style={styles.tip} size={12} color={theme['c-500']}>{t('setting_audio_effect_auto_eq_tip')}</Text>
    </View>
  )
})

const styles = createStyle({
  content: {
    paddingLeft: 25,
    marginBottom: 12,
  },
  tip: {
    marginTop: 6,
  },
})
