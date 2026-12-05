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
      }

      type EqMode = 'dynamics' | 'equalizer' | 'none'

      interface Status {
        sessionId: number
        attached: boolean
        eqMode: EqMode
        bandCount: number
        error: string | null
        dynamicsSupported: boolean
        equalizerSupported: boolean
        bassSupported: boolean
        virtualizerSupported: boolean
        loudnessSupported: boolean
      }

      interface Capabilities {
        dynamics: boolean
        equalizer: boolean
        bassBoost: boolean
        virtualizer: boolean
        loudnessEnhancer: boolean
        androidSdk: number
      }

      type Preset = 'flat' | 'pop' | 'rock' | 'jazz' | 'classical' | 'bass' | 'vocal' | 'custom'
    }
  }
}

export {}
