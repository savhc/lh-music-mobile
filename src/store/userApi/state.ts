
interface InitState {
  list: LH.UserApi.UserApiInfo[]
  status: {
    status: boolean
    message?: string
  }
  apis: Partial<LH.UserApi.UserApiSources>
}
const state: InitState = {
  list: [],
  status: {
    status: false,
    message: 'initing',
  },
  apis: {},
}


export {
  state,
}
