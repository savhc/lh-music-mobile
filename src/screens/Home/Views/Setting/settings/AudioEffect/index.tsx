import { memo } from 'react'

import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'

import Section from '../../components/Section'
import IsEnable from './IsEnable'
import Preset from './Preset'
import Equalizer from './Equalizer'
import Preamp from './Preamp'
import Enhancements from './Enhancements'
import Limiter from './Limiter'
import StatusHint from './StatusHint'
import Reset from './Reset'

export default memo(() => {
  const t = useI18n()
  const enable = useSettingValue('audioEffect.enable')

  return (
    <Section title={t('setting_audio_effect')}>
      <IsEnable />
      {enable
        ? (
            <>
              <StatusHint />
              <Preset />
              <Equalizer />
              <Preamp />
              <Enhancements />
              <Limiter />
              <Reset />
            </>
          )
        : null}
    </Section>
  )
})
