import { NativeEventEmitter, NativeModules, Platform } from 'react-native'

interface AudioEffectNativeModule {
  getCapabilities: () => Promise<LH.AudioEffect.Capabilities>
  getStatus: () => Promise<LH.AudioEffect.Status>
  setConfig: (config: LH.AudioEffect.Config) => Promise<LH.AudioEffect.Status>
  release: () => Promise<void>
  addListener?: (eventName: string) => void
  removeListeners?: (count: number) => void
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

export const getStatus = async(): Promise<LH.AudioEffect.Status | null> => {
  if (!isAudioEffectSupported) return null
  return NativeAudioEffect!.getStatus()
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
  if (emitter == null || NativeAudioEffect == null) return () => {}
  // Android 上 NativeEventEmitter 不会自动触发原生 addListener，
  // 原生端若按监听数决定发不发事件就会永远收不到状态，这里手动登记一次
  NativeAudioEffect.addListener?.('audio-effect-status')
  const subscription = emitter.addListener('audio-effect-status', listener)
  return () => {
    subscription.remove()
    NativeAudioEffect?.removeListeners?.(1)
  }
}
