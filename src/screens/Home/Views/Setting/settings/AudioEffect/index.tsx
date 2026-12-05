import { memo } from 'react'

import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'

import Section from '../../components/Section'
import IsEnable from './IsEnable'
import StatusHint from './StatusHint'
import ResponseCurve from './ResponseCurve'
import Preset from './Preset'
import Equalizer from './Equalizer'
import Preamp from './Preamp'
import Enhancements from './Enhancements'
import Reverb from './Reverb'
import Limiter from './Limiter'
import AutoEqImport from './AutoEqImport'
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
              <ResponseCurve />
              <Preset />
              <Equalizer />
              <Preamp />
              <Enhancements />
              <Reverb />
              <Limiter />
              <AutoEqImport />
              <Reset />
            </>
          )
        : null}
    </Section>
  )
})
