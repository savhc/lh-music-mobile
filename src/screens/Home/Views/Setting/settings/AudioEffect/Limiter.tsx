import { memo } from 'react'
import { View } from 'react-native'

import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { createStyle } from '@/utils/tools'

import CheckBoxItem from '../../components/CheckBoxItem'

export default memo(() => {
  const t = useI18n()
  const limiterEnable = useSettingValue('audioEffect.limiterEnable')

  return (
    <View style={styles.content}>
      <CheckBoxItem
        check={limiterEnable}
        onChange={value => { updateSetting({ 'audioEffect.limiterEnable': value }) }}
        helpDesc={t('setting_audio_effect_limiter_tip')}
        label={t('setting_audio_effect_limiter_enable')}
      />
    </View>
  )
})

const styles = createStyle({
  content: {
    marginTop: 5,
  },
})
