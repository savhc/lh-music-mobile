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

const LevelRow = ({ value, minimumValue, maximumValue, step, format, onChange }: {
  value: number
  minimumValue: number
  maximumValue: number
  step: number
  format: (value: number) => string
  onChange: (value: number) => void
}) => {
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
    onChange(next)
  }, [onChange, value])

  return (
    <View style={styles.row}>
      <Slider
        minimumValue={minimumValue}
        maximumValue={maximumValue}
        step={step}
        value={value}
        onSlidingStart={handleSlidingStart}
        onValueChange={handleValueChange}
        onSlidingComplete={handleSlidingComplete}
      />
      <Text style={styles.value} color={theme['c-primary-font']} size={12}>{format(isSliding ? displayValue : value)}</Text>
    </View>
  )
}

export default memo(() => {
  const t = useI18n()
  const bassEnable = useSettingValue('audioEffect.bassEnable')
  const bassStrength = useSettingValue('audioEffect.bassStrength')
  const virtualizerEnable = useSettingValue('audioEffect.virtualizerEnable')
  const virtualizerStrength = useSettingValue('audioEffect.virtualizerStrength')
  const loudnessEnable = useSettingValue('audioEffect.loudnessEnable')
  const loudnessGain = useSettingValue('audioEffect.loudnessGain')

  return (
    <>
      <SubTitle title={t('setting_audio_effect_bass')}>
        <CheckBox
          check={bassEnable}
          label={t('setting_audio_effect_bass_enable')}
          onChange={value => { updateSetting({ 'audioEffect.bassEnable': value }) }}
          need
        />
        {bassEnable
          ? (
              <LevelRow
                value={bassStrength}
                minimumValue={0}
                maximumValue={1000}
                step={20}
                format={value => `${value}`}
                onChange={value => { updateSetting({ 'audioEffect.bassStrength': value }) }}
              />
            )
          : null}
      </SubTitle>

      <SubTitle title={t('setting_audio_effect_virtualizer')}>
        <CheckBox
          check={virtualizerEnable}
          label={t('setting_audio_effect_virtualizer_enable')}
          onChange={value => { updateSetting({ 'audioEffect.virtualizerEnable': value }) }}
          need
        />
        {virtualizerEnable
          ? (
              <LevelRow
                value={virtualizerStrength}
                minimumValue={0}
                maximumValue={1000}
                step={20}
                format={value => `${value}`}
                onChange={value => { updateSetting({ 'audioEffect.virtualizerStrength': value }) }}
              />
            )
          : null}
      </SubTitle>

      <SubTitle title={t('setting_audio_effect_loudness')}>
        <CheckBox
          check={loudnessEnable}
          label={t('setting_audio_effect_loudness_enable')}
          onChange={value => { updateSetting({ 'audioEffect.loudnessEnable': value }) }}
          need
        />
        {loudnessEnable
          ? (
              <LevelRow
                value={loudnessGain}
                minimumValue={0}
                maximumValue={1500}
                step={50}
                format={value => `${(value / 100).toFixed(1)} dB`}
                onChange={value => { updateSetting({ 'audioEffect.loudnessGain': value }) }}
              />
            )
          : null}
      </SubTitle>
    </>
  )
})

const styles = createStyle({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 25,
  },
  value: {
    width: 62,
    textAlign: 'right',
  },
})
