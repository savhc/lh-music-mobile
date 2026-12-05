import { memo, useCallback, useState } from 'react'
import { View } from 'react-native'

import CheckBox from '@/components/common/CheckBox'
import Text from '@/components/common/Text'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'

import Slider from '../../components/Slider'
import SubTitle from '../../components/SubTitle'

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const preamp = useSettingValue('audioEffect.preamp')
  const autoPreamp = useSettingValue('audioEffect.autoPreamp')
  const [displayValue, setDisplayValue] = useState(preamp)
  const [isSliding, setSliding] = useState(false)

  const handleSlidingStart = useCallback(() => {
    setSliding(true)
  }, [])

  const handleValueChange = useCallback((next: number) => {
    setDisplayValue(next)
  }, [])

  const handleSlidingComplete = useCallback((next: number) => {
    setSliding(false)
    if (next === preamp) return
    updateSetting({ 'audioEffect.preamp': next })
  }, [preamp])

  return (
    <SubTitle title={t('setting_audio_effect_preamp')}>
      <View style={styles.checkbox}>
        <CheckBox
          check={autoPreamp}
          label={t('setting_audio_effect_auto_preamp')}
          onChange={value => { updateSetting({ 'audioEffect.autoPreamp': value }) }}
        />
      </View>
      <View style={styles.row}>
        <Slider
          minimumValue={-12}
          maximumValue={12}
          step={1}
          value={preamp}
          onSlidingStart={handleSlidingStart}
          onValueChange={handleValueChange}
          onSlidingComplete={handleSlidingComplete}
        />
        <Text style={styles.value} color={theme['c-primary-font']} size={12}>{isSliding ? displayValue : preamp} dB</Text>
      </View>
    </SubTitle>
  )
})

const styles = createStyle({
  checkbox: {
    paddingLeft: 25,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 25,
  },
  value: {
    width: 52,
    textAlign: 'right',
  },
})
