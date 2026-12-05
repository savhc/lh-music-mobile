import { memo, useMemo } from 'react'
import { View } from 'react-native'

import {
  AUDIO_EFFECT_BAND_KEYS,
  AUDIO_EFFECT_GAIN_LIMIT,
  interpolateBandGain,
} from '@/core/audioEffect'
import { useSetting } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'

const CURVE_HEIGHT = 76
const COLUMN_COUNT = 40
const FREQ_MIN = 20
const FREQ_MAX = 20000

/** 把 10 段增益插值成一条频响柱状图，比一堆滑块直观 */
export default memo(() => {
  const theme = useTheme()
  const setting = useSetting()

  const gains = useMemo(() => {
    const bands = AUDIO_EFFECT_BAND_KEYS.map(key => setting[key])
    return Array.from({ length: COLUMN_COUNT }, (_, index) => {
      const freq = FREQ_MIN * Math.pow(FREQ_MAX / FREQ_MIN, index / (COLUMN_COUNT - 1))
      return interpolateBandGain(bands, freq)
    })
  }, [setting])

  const half = CURVE_HEIGHT / 2

  return (
    <View style={styles.wrapper}>
      <View style={{ ...styles.curve, height: CURVE_HEIGHT, backgroundColor: theme['c-primary-background'] }}>
        {gains.map((gain, index) => {
          const bar = Math.max(1, Math.abs(gain) / AUDIO_EFFECT_GAIN_LIMIT * (half - 2))
          return (
            <View key={index} style={styles.column}>
              <View style={styles.top}>
                <View style={{ width: '100%', height: gain > 0 ? bar : 0, backgroundColor: theme['c-primary'], opacity: 0.85 }} />
              </View>
              <View style={styles.bottom}>
                <View style={{ width: '100%', height: gain < 0 ? bar : 0, backgroundColor: theme['c-primary'], opacity: 0.85 }} />
              </View>
            </View>
          )
        })}
        <View style={{ ...styles.zero, top: half - 0.5, backgroundColor: theme['c-primary-alpha-300'] }} />
      </View>
    </View>
  )
})

const styles = createStyle({
  wrapper: {
    paddingLeft: 25,
    marginBottom: 10,
  },
  curve: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 4,
    overflow: 'hidden',
    marginRight: 15,
    paddingHorizontal: 4,
  },
  column: {
    flex: 1,
    flexDirection: 'column',
  },
  top: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  bottom: {
    flex: 1,
    justifyContent: 'flex-start',
  },
  zero: {
    position: 'absolute',
    left: 4,
    right: 4,
    height: 1,
  },
})
