import { NativeEventEmitter, NativeModules, Platform } from 'react-native'

interface AudioEffectNativeModule {
  getCapabilities: () => Promise<LH.AudioEffect.Capabilities>
  setConfig: (config: LH.AudioEffect.Config) => Promise<LH.AudioEffect.Status>
  release: () => Promise<void>
}

const NativeAudioEffect = (NativeModules as Record<string, unknown>).AudioEffectModule as AudioEffectNativeModule | undefined

export const isAudioEffectSupported = Platform.OS === 'android' && NativeAudioEffect != null

let emitter: NativeEventEmitter | null = null
if (isAudioEffectSupported) {
  emitter = new NativeEventEmitter(NativeAudioEffect as unknown as ConstructorParameters<typeof NativeEventEmitter>[0])
}

export const getCapabilities = async(): Promise<LH.AudioEffect.Capabilities | null> => {
  if (!isAudioEffectSupported) return null
  return NativeAudioEffect!.getCapabilities()
}

export const setConfig = async(config: LH.AudioEffect.Config): Promise<LH.AudioEffect.Status | null> => {
  if (!isAudioEffectSupported) return null
  return NativeAudioEffect!.setConfig(config)
}

export const release = async(): Promise<void> => {
  if (!isAudioEffectSupported) return
  await NativeAudioEffect!.release()
}

export const addStatusListener = (listener: (status: LH.AudioEffect.Status) => void): (() => void) => {
  if (emitter == null) return () => {}
  const subscription = emitter.addListener('audio-effect-status', listener)
  return () => { subscription.remove() }
}
