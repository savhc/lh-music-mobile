import { useEffect, useState } from 'react'

import settingState from '@/store/setting/state'
import {
  addStatusListener,
  getCapabilities,
  isAudioEffectSupported,
  setConfig as setNativeConfig,
} from '@/utils/nativeModules/audioEffect'

/** 10 段均衡器的频段（与原生引擎的 BAND_CUTOFFS 保持一致） */
export const AUDIO_EFFECT_BANDS = [
  { freq: 31.25, label: '31' },
  { freq: 62.5, label: '63' },
  { freq: 125, label: '125' },
  { freq: 250, label: '250' },
  { freq: 500, label: '500' },
  { freq: 1000, label: '1K' },
  { freq: 2000, label: '2K' },
  { freq: 4000, label: '4K' },
  { freq: 8000, label: '8K' },
  { freq: 16000, label: '16K' },
] as const

export const AUDIO_EFFECT_BAND_KEYS = [
  'audioEffect.band0',
  'audioEffect.band1',
  'audioEffect.band2',
  'audioEffect.band3',
  'audioEffect.band4',
  'audioEffect.band5',
  'audioEffect.band6',
  'audioEffect.band7',
  'audioEffect.band8',
  'audioEffect.band9',
] as const

export const AUDIO_EFFECT_PRESETS: Array<{ id: LH.AudioEffect.Preset, label: string }> = [
  { id: 'flat', label: 'setting_audio_effect_preset_flat' },
  { id: 'pop', label: 'setting_audio_effect_preset_pop' },
  { id: 'rock', label: 'setting_audio_effect_preset_rock' },
  { id: 'jazz', label: 'setting_audio_effect_preset_jazz' },
  { id: 'classical', label: 'setting_audio_effect_preset_classical' },
  { id: 'bass', label: 'setting_audio_effect_preset_bass' },
  { id: 'vocal', label: 'setting_audio_effect_preset_vocal' },
  { id: 'custom', label: 'setting_audio_effect_preset_custom' },
]

export const EQ_PRESET_GAINS: Record<Exclude<LH.AudioEffect.Preset, 'custom'>, number[]> = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  pop: [-1, 0, 2, 3, 2, 0, -1, -1, 1, 1],
  rock: [4, 3, 2, 0, -1, -1, 0, 2, 3, 4],
  jazz: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3],
  classical: [3, 2, 1, 0, 0, 0, 0, 1, 2, 3],
  bass: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
  vocal: [-2, -1, 0, 1, 3, 4, 4, 2, 0, -1],
}

export interface AudioEffectState {
  status: LH.AudioEffect.Status | null
  capabilities: LH.AudioEffect.Capabilities | null
}

export const audioEffectState: AudioEffectState = {
  status: null,
  capabilities: null,
}

const listeners = new Set<() => void>()

const notify = () => {
  listeners.forEach(listener => { listener() })
}

export const subscribeAudioEffect = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const useAudioEffectState = (): AudioEffectState => {
  const [state, setState] = useState<AudioEffectState>(audioEffectState)

  useEffect(() => {
    const listener = () => { setState({ ...audioEffectState }) }
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }, [])

  return state
}

/** 把设置项转换成原生引擎配置 */
export const buildAudioEffectConfig = (setting: LH.AppSetting): LH.AudioEffect.Config => ({
  enabled: setting['audioEffect.enable'],
  eqEnabled: setting['audioEffect.eqEnable'],
  bands: [
    setting['audioEffect.band0'],
    setting['audioEffect.band1'],
    setting['audioEffect.band2'],
    setting['audioEffect.band3'],
    setting['audioEffect.band4'],
    setting['audioEffect.band5'],
    setting['audioEffect.band6'],
    setting['audioEffect.band7'],
    setting['audioEffect.band8'],
    setting['audioEffect.band9'],
  ],
  preampDb: setting['audioEffect.preamp'],
  bassEnabled: setting['audioEffect.bassEnable'],
  bassStrength: setting['audioEffect.bassStrength'],
  virtualizerEnabled: setting['audioEffect.virtualizerEnable'],
  virtualizerStrength: setting['audioEffect.virtualizerStrength'],
  loudnessEnabled: setting['audioEffect.loudnessEnable'],
  loudnessGainMb: setting['audioEffect.loudnessGain'],
  limiterEnabled: setting['audioEffect.limiterEnable'],
})

const applyAudioEffect = async() => {
  const status = await setNativeConfig(buildAudioEffectConfig(settingState.setting)).catch(err => {
    console.error('set audio effect config failed', err)
    return null
  })
  if (status) {
    audioEffectState.status = status
    notify()
  }
}

const handleConfigUpdated = (keys: Array<keyof LH.AppSetting>) => {
  if (!keys.some(key => key.startsWith('audioEffect.'))) return
  void applyAudioEffect()
}

let inited = false

/**
 * 初始化音效引擎：获取设备能力、监听原生状态并同步当前设置。
 * 非 Android 平台直接跳过。
 */
export const initAudioEffect = async() => {
  if (inited || !isAudioEffectSupported) return
  inited = true

  const capabilities = await getCapabilities().catch(() => null)
  if (capabilities) {
    audioEffectState.capabilities = capabilities
    notify()
  }

  addStatusListener(status => {
    audioEffectState.status = status
    notify()
  })

  global.state_event.on('configUpdated', handleConfigUpdated)

  await applyAudioEffect()
}
