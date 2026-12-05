import { memo } from 'react'
import { StyleSheet, View } from 'react-native'

import CheckBox from '@/components/common/CheckBox'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import {
  AUDIO_EFFECT_BAND_KEYS,
  AUDIO_EFFECT_PRESETS,
  EQ_PRESET_GAINS,
} from '@/core/audioEffect'

import SubTitle from '../../components/SubTitle'

const Item = ({ id, label }: {
  id: LH.AudioEffect.Preset
  label: string
}) => {
  const t = useI18n()
  const preset = useSettingValue('audioEffect.preset')

  const handleChange = () => {
    if (id === 'custom') return
    const gains = EQ_PRESET_GAINS[id]
    const update: Partial<LH.AppSetting> = { 'audioEffect.preset': id }
    gains.forEach((gain, index) => {
      update[AUDIO_EFFECT_BAND_KEYS[index]] = gain
    })
    updateSetting(update)
  }

  return (
    <CheckBox
      marginRight={8}
      check={preset === id}
      label={t(label as Parameters<typeof t>[0])}
      onChange={handleChange}
      need
      disabled={id === 'custom'}
    />
  )
}

export default memo(() => {
  const t = useI18n()

  return (
    <SubTitle title={t('setting_audio_effect_preset')}>
      <View style={styles.list}>
        {AUDIO_EFFECT_PRESETS.map(({ id, label }) => (
          <Item key={id} id={id} label={label} />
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
