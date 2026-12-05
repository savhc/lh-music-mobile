import { memo } from 'react'
import { StyleSheet, View } from 'react-native'

import CheckBox from '@/components/common/CheckBox'
import { AUDIO_EFFECT_REVERB_PRESETS } from '@/core/audioEffect'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'

import SubTitle from '../../components/SubTitle'

export default memo(() => {
  const t = useI18n()
  const preset = useSettingValue('audioEffect.reverbPreset')

  return (
    <SubTitle title={t('setting_audio_effect_reverb')}>
      <View style={styles.list}>
        {AUDIO_EFFECT_REVERB_PRESETS.map(item => (
          <CheckBox
            key={item.value}
            marginRight={8}
            check={preset === item.value}
            label={t(item.label as Parameters<typeof t>[0])}
            onChange={() => {
              updateSetting({
                'audioEffect.reverbPreset': item.value,
                // 选“关闭”时顺手把开关也关掉，避免出现预设为空却仍在处理的状态
                'audioEffect.reverbEnable': item.value > 0,
              })
            }}
            need
          />
        ))}
      </View>
    </SubTitle>
  )
})

const styles = StyleSheet.create({
  list: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
})
