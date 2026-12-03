import defaultSetting from '@/config/defaultSetting'


interface InitState {
  setting: LH.AppSetting
}

const state: InitState = {
  setting: { ...defaultSetting },
}


export default state
