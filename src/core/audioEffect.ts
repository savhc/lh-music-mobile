import { useEffect, useState } from 'react'

import settingState from '@/store/setting/state'
import {
  addStatusListener,
  getCapabilities,
  getStatus,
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

/** PresetReverb 的系统预设值，0 表示关闭 */
export const AUDIO_EFFECT_REVERB_PRESETS = [
  { value: 0, label: 'setting_audio_effect_reverb_off' },
  { value: 1, label: 'setting_audio_effect_reverb_small_room' },
  { value: 2, label: 'setting_audio_effect_reverb_medium_room' },
  { value: 3, label: 'setting_audio_effect_reverb_large_room' },
  { value: 4, label: 'setting_audio_effect_reverb_medium_hall' },
  { value: 5, label: 'setting_audio_effect_reverb_large_hall' },
  { value: 6, label: 'setting_audio_effect_reverb_plate' },
] as const

/** 均衡器单段增益上限，和设置页滑块保持一致 */
export const AUDIO_EFFECT_GAIN_LIMIT = 12

const clampGain = (value: number) => Math.min(AUDIO_EFFECT_GAIN_LIMIT, Math.max(-AUDIO_EFFECT_GAIN_LIMIT, value))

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

const readBands = (setting: LH.AppSetting) => [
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
]

/** 按对数频率在 10 段增益之间插值，频响曲线用 */
export const interpolateBandGain = (bands: number[], freq: number) => {
  const first = AUDIO_EFFECT_BANDS[0].freq
  const last = AUDIO_EFFECT_BANDS[AUDIO_EFFECT_BANDS.length - 1].freq
  if (freq <= first) return bands[0]
  if (freq >= last) return bands[bands.length - 1]

  let index = 0
  while (index < AUDIO_EFFECT_BANDS.length - 2 && AUDIO_EFFECT_BANDS[index + 1].freq < freq) index++

  const low = AUDIO_EFFECT_BANDS[index].freq
  const high = AUDIO_EFFECT_BANDS[index + 1].freq
  const ratio = Math.log(freq / low) / Math.log(high / low)
  return bands[index] + (bands[index + 1] - bands[index]) * ratio
}

/** 把设置项转换成原生引擎配置 */
export const buildAudioEffectConfig = (setting: LH.AppSetting): LH.AudioEffect.Config => {
  const bands = readBands(setting)
  // 某段拉高多少就提前压掉多少，否则提升低频后很容易削波，听起来就是破音
  const autoPreamp = setting['audioEffect.autoPreamp'] ? -Math.max(0, ...bands) : 0
  return {
    enabled: setting['audioEffect.enable'],
    eqEnabled: setting['audioEffect.eqEnable'],
    bands,
    preampDb: setting['audioEffect.preamp'] + autoPreamp,
    bassEnabled: setting['audioEffect.bassEnable'],
    bassStrength: setting['audioEffect.bassStrength'],
    virtualizerEnabled: setting['audioEffect.virtualizerEnable'],
    virtualizerStrength: setting['audioEffect.virtualizerStrength'],
    loudnessEnabled: setting['audioEffect.loudnessEnable'],
    loudnessGainMb: setting['audioEffect.loudnessGain'],
    limiterEnabled: setting['audioEffect.limiterEnable'],
    reverbEnabled: setting['audioEffect.reverbEnable'],
    reverbPreset: setting['audioEffect.reverbPreset'],
  }
}

const applyAudioEffect = async() => {
  const status = await setNativeConfig(buildAudioEffectConfig(settingState.setting)).catch(err => {
    console.error('音效配置下发失败', err)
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

export interface AutoEqFilter {
  type: 'PK' | 'LSC' | 'HSC'
  fc: number
  gain: number
  q: number
}

const PREAMP_RXP = /Preamp:\s*(-?\d+(?:\.\d+)?)\s*dB/i
const FILTER_RXP = /Filter\s*\d+:\s*ON\s+(PK|PEQ|LSC|HSC|LS|HS)\s+Fc\s+(\d+(?:\.\d+)?)\s*Hz\s+Gain\s+([+-]?\d+(?:\.\d+)?)\s*dB(?:\s+Q\s+(\d+(?:\.\d+)?))?/gi
const GRAPHIC_RXP = /GraphicEQ:\s*(.+)/i

export const parseAutoEqParametric = (text: string): { preamp: number, filters: AutoEqFilter[] } | null => {
  const preamp = Number(PREAMP_RXP.exec(text)?.[1] ?? 0)
  const filters: AutoEqFilter[] = []
  FILTER_RXP.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = FILTER_RXP.exec(text)) != null) {
    const type = match[1].toUpperCase()
    filters.push({
      type: type == 'LSC' || type == 'LS' ? 'LSC' : type == 'HSC' || type == 'HS' ? 'HSC' : 'PK',
      fc: Number(match[2]),
      gain: Number(match[3]),
      q: match[4] ? Number(match[4]) : 0.7071,
    })
  }
  return filters.length ? { preamp: Number.isFinite(preamp) ? preamp : 0, filters } : null
}

export const parseAutoEqGraphic = (text: string): Array<{ freq: number, gain: number }> | null => {
  const line = GRAPHIC_RXP.exec(text)?.[1]
  if (!line) return null
  const points = line.split(';').map(item => {
    const [freq, gain] = item.trim().split(/\s+/)
    return { freq: Number(freq), gain: Number(gain) }
  }).filter(point => Number.isFinite(point.freq) && Number.isFinite(point.gain))
  return points.length > 1 ? points : null
}

/** 对数频率线性插值，GraphicEQ 的点通常比 10 段密得多 */
const interpolateGraphic = (points: Array<{ freq: number, gain: number }>, freq: number) => {
  const sorted = [...points].sort((a, b) => a.freq - b.freq)
  if (freq <= sorted[0].freq) return sorted[0].gain
  const last = sorted[sorted.length - 1]
  if (freq >= last.freq) return last.gain

  for (let i = 1; i < sorted.length; i++) {
    const right = sorted[i]
    if (right.freq < freq) continue
    const left = sorted[i - 1]
    const ratio = Math.log(freq / left.freq) / Math.log(right.freq / left.freq)
    return left.gain + (right.gain - left.gain) * ratio
  }
  return 0
}

const safePreamp = (bands: number[], preamp: number) => {
  const peak = Math.max(0, ...bands)
  return Math.min(preamp, -peak)
}

/**
 * 把 AutoEq 导出的曲线转成 10 段增益
 * 支持 ParametricEQ.txt 与 GraphicEQ.txt 两种官方格式
 */
export const autoEqTextToBands = (text: string): { bands: number[], preamp: number } | null => {
  const parametric = parseAutoEqParametric(text)
  if (parametric) {
    const bands = AUDIO_EFFECT_BANDS.map(({ freq }) => {
      // 取中心频率最接近的滤波器，和 AutoEq 官方导出 10 段的结果基本一致
      let best = parametric.filters[0]
      let bestDistance = Math.abs(Math.log(best.fc / freq))
      for (const filter of parametric.filters) {
        const distance = Math.abs(Math.log(filter.fc / freq))
        if (distance < bestDistance) {
          best = filter
          bestDistance = distance
        }
      }
      return Math.round(clampGain(best.gain))
    })
    return { bands, preamp: safePreamp(bands, parametric.preamp) }
  }

  const graphic = parseAutoEqGraphic(text)
  if (graphic) {
    const bands = AUDIO_EFFECT_BANDS.map(({ freq }) => Math.round(clampGain(interpolateGraphic(graphic, freq))))
    return { bands, preamp: safePreamp(bands, 0) }
  }

  return null
}

/** 主动拉一次真实状态，播放器刚起来时用 */
export const refreshAudioEffect = async() => {
  if (!isAudioEffectSupported) return
  const status = await getStatus().catch(() => null)
  if (!status) return
  audioEffectState.status = status
  notify()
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
