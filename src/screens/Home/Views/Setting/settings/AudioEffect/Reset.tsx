import { memo } from 'react'
import { View } from 'react-native'

import defaultSetting from '@/config/defaultSetting'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { createStyle, toast } from '@/utils/tools'

import Button from '../../components/Button'

const resetSetting: Partial<LH.AppSetting> = {
  'audioEffect.eqEnable': defaultSetting['audioEffect.eqEnable'],
  'audioEffect.preset': defaultSetting['audioEffect.preset'],
  'audioEffect.preamp': defaultSetting['audioEffect.preamp'],
  'audioEffect.band0': defaultSetting['audioEffect.band0'],
  'audioEffect.band1': defaultSetting['audioEffect.band1'],
  'audioEffect.band2': defaultSetting['audioEffect.band2'],
  'audioEffect.band3': defaultSetting['audioEffect.band3'],
  'audioEffect.band4': defaultSetting['audioEffect.band4'],
  'audioEffect.band5': defaultSetting['audioEffect.band5'],
  'audioEffect.band6': defaultSetting['audioEffect.band6'],
  'audioEffect.band7': defaultSetting['audioEffect.band7'],
  'audioEffect.band8': defaultSetting['audioEffect.band8'],
  'audioEffect.band9': defaultSetting['audioEffect.band9'],
  'audioEffect.bassEnable': defaultSetting['audioEffect.bassEnable'],
  'audioEffect.bassStrength': defaultSetting['audioEffect.bassStrength'],
  'audioEffect.virtualizerEnable': defaultSetting['audioEffect.virtualizerEnable'],
  'audioEffect.virtualizerStrength': defaultSetting['audioEffect.virtualizerStrength'],
  'audioEffect.loudnessEnable': defaultSetting['audioEffect.loudnessEnable'],
  'audioEffect.loudnessGain': defaultSetting['audioEffect.loudnessGain'],
  'audioEffect.limiterEnable': defaultSetting['audioEffect.limiterEnable'],
  'audioEffect.reverbEnable': defaultSetting['audioEffect.reverbEnable'],
  'audioEffect.reverbPreset': defaultSetting['audioEffect.reverbPreset'],
  'audioEffect.autoPreamp': defaultSetting['audioEffect.autoPreamp'],
}

export default memo(() => {
  const t = useI18n()

  const handlePress = () => {
    updateSetting(resetSetting)
    toast(t('setting_audio_effect_reset_tip'))
  }

  return (
    <View style={styles.content}>
      <Button onPress={handlePress}>{t('setting_audio_effect_reset')}</Button>
    </View>
  )
})

const styles = createStyle({
  content: {
    paddingLeft: 25,
    marginBottom: 10,
  },
})
