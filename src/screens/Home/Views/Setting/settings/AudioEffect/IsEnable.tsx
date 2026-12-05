import { memo } from 'react'
import { View } from 'react-native'

import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { createStyle, toast } from '@/utils/tools'

import CheckBoxItem from '../../components/CheckBoxItem'

export default memo(() => {
  const t = useI18n()
  const enable = useSettingValue('audioEffect.enable')
  const isEnableAudioOffload = useSettingValue('player.isEnableAudioOffload')

  const handleChange = (value: boolean) => {
    updateSetting({ 'audioEffect.enable': value })
    if (value && isEnableAudioOffload) toast(t('setting_audio_effect_offload_tip'))
  }

  return (
    <View style={styles.content}>
      <CheckBoxItem
        check={enable}
        onChange={handleChange}
        helpDesc={t('setting_audio_effect_enable_tip')}
        label={t('setting_audio_effect_enable')}
      />
    </View>
  )
})

const styles = createStyle({
  content: {
    marginTop: 5,
  },
})
