import { memo, useCallback, useState } from 'react'
import { View } from 'react-native'

import CheckBox from '@/components/common/CheckBox'
import Text from '@/components/common/Text'
import { updateSetting } from '@/core/common'
import { AUDIO_EFFECT_BANDS, AUDIO_EFFECT_BAND_KEYS } from '@/core/audioEffect'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'

import Slider from '../../components/Slider'
import SubTitle from '../../components/SubTitle'

const BandRow = ({ index }: { index: number }) => {
  const key = AUDIO_EFFECT_BAND_KEYS[index]
  const value = useSettingValue(key)
  const theme = useTheme()
  const [displayValue, setDisplayValue] = useState(value)
  const [isSliding, setSliding] = useState(false)

  const handleSlidingStart = useCallback(() => {
    setSliding(true)
  }, [])

  const handleValueChange = useCallback((next: number) => {
    setDisplayValue(next)
  }, [])

  const handleSlidingComplete = useCallback((next: number) => {
    setSliding(false)
    if (next === value) return
    const update: Partial<LH.AppSetting> = {
      [key]: next,
      'audioEffect.preset': 'custom',
    }
    updateSetting(update)
  }, [key, value])

  const text = `${isSliding ? displayValue : value} dB`

  return (
    <View style={styles.row}>
      <Text style={styles.bandLabel} color={theme['c-font']} size={12}>{AUDIO_EFFECT_BANDS[index].label}</Text>
      <Slider
        minimumValue={-12}
        maximumValue={12}
        step={1}
        value={value}
        onSlidingStart={handleSlidingStart}
        onValueChange={handleValueChange}
        onSlidingComplete={handleSlidingComplete}
      />
      <Text style={styles.bandValue} color={theme['c-primary-font']} size={12}>{text}</Text>
    </View>
  )
}

export default memo(() => {
  const t = useI18n()
  const eqEnable = useSettingValue('audioEffect.eqEnable')

  return (
    <SubTitle title={`${t('setting_audio_effect_equalizer')} (Hz)`}>
      <CheckBox
        check={eqEnable}
        label={t('setting_audio_effect_equalizer_enable')}
        onChange={value => { updateSetting({ 'audioEffect.eqEnable': value }) }}
        need
      />
      {eqEnable
        ? AUDIO_EFFECT_BANDS.map((band, index) => <BandRow key={band.label} index={index} />)
        : null}
    </SubTitle>
  )
})

const styles = createStyle({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 25,
  },
  bandLabel: {
    width: 34,
  },
  bandValue: {
    width: 52,
    textAlign: 'right',
  },
})
