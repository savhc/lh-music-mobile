import { memo } from 'react'
import { View } from 'react-native'

import Text from '@/components/common/Text'
import { useAudioEffectState } from '@/core/audioEffect'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const { status, capabilities } = useAudioEffectState()

  let message: string
  if (status?.error) {
    message = t('setting_audio_effect_status_error', { error: status.error })
  } else if (status?.attached) {
    message = status.eqMode === 'dynamics'
      ? t('setting_audio_effect_status_dynamics', { bands: status.bandCount })
      : t('setting_audio_effect_status_equalizer', { bands: status.bandCount })
  } else {
    message = t('setting_audio_effect_status_waiting')
  }

  return (
    <View style={styles.content}>
      <Text color={theme['c-500']} size={12}>{message}</Text>
      {status?.warning
        ? <Text style={styles.tip} color={theme['c-500']} size={12}>{t('setting_audio_effect_status_warning', { warning: status.warning })}</Text>
        : null}
      {status?.controlLost
        ? <Text style={styles.tip} color={theme['c-500']} size={12}>{t('setting_audio_effect_status_control_lost')}</Text>
        : null}
      {capabilities && !capabilities.dynamics
        ? <Text style={styles.tip} color={theme['c-500']} size={12}>{t('setting_audio_effect_dynamics_unsupported')}</Text>
        : null}
    </View>
  )
})

const styles = createStyle({
  content: {
    paddingLeft: 25,
    marginBottom: 18,
  },
  tip: {
    marginTop: 4,
  },
})
