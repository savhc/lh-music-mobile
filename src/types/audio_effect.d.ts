declare global {
  namespace LH {
    namespace AudioEffect {
      /**
       * 传给原生音效引擎的配置
       */
      interface Config {
        enabled: boolean
        eqEnabled: boolean
        /** 10 段增益，单位 dB */
        bands: number[]
        /** 前级增益，单位 dB */
        preampDb: number
        bassEnabled: boolean
        /** 0 - 1000 */
        bassStrength: number
        virtualizerEnabled: boolean
        /** 0 - 1000 */
        virtualizerStrength: number
        loudnessEnabled: boolean
        /** 毫贝（mB），100 mB = 1 dB */
        loudnessGainMb: number
        limiterEnabled: boolean
        reverbEnabled: boolean
        /** 0 关闭，1 小房间 … 6 板式混响 */
        reverbPreset: number
      }

      type EqMode = 'dynamics' | 'equalizer' | 'none'

      interface Status {
        sessionId: number
        attached: boolean
        eqMode: EqMode
        /** 底层实际生效的频段数，不等于界面上的 10 段 */
        bandCount: number
        error: string | null
        /** 降级或限额之类的提示，不算失败 */
        warning: string | null
        controlLost: boolean
        dynamicsSupported: boolean
        equalizerSupported: boolean
        bassSupported: boolean
        virtualizerSupported: boolean
        loudnessSupported: boolean
        reverbSupported: boolean
      }

      interface Capabilities {
        dynamics: boolean
        equalizer: boolean
        bassBoost: boolean
        virtualizer: boolean
        loudnessEnhancer: boolean
        reverb: boolean
        androidSdk: number
      }

      type Preset = 'flat' | 'pop' | 'rock' | 'jazz' | 'classical' | 'bass' | 'vocal' | 'custom'
    }
  }
}

export {}
