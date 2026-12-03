
interface InitState {
  status: LH.Sync.Status
  serverName: string
  type: keyof LH.Sync.ModeTypes
  syncModeComponentId: string
}
const state: InitState = {
  status: {
    status: false,
    message: '',
  },
  serverName: '',
  type: 'list',
  syncModeComponentId: '',
}


export default state
