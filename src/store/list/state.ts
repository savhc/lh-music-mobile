import { LIST_IDS } from '@/config/constant'


export interface InitState {
  allMusicList: Map<string, LH.Music.MusicInfo[]>
  defaultList: LH.List.MyDefaultListInfo
  loveList: LH.List.MyLoveListInfo
  tempList: LH.List.MyTempListInfo
  userList: LH.List.UserListInfo[]
  activeListId: string

  allList: Array<LH.List.MyDefaultListInfo | LH.List.MyLoveListInfo | LH.List.UserListInfo>

  tempListMeta: {
    id: string
  }

  fetchingListStatus: Record<string, boolean>
}

const state: InitState = {
  allMusicList: new Map(),
  defaultList: {
    id: LIST_IDS.DEFAULT,
    name: '试听列表',
  },
  loveList: {
    id: LIST_IDS.LOVE,
    name: '我的收藏',
  },
  tempList: {
    id: LIST_IDS.TEMP,
    name: '临时列表',
    meta: {},
  },
  userList: [],
  activeListId: '',
  allList: [],
  tempListMeta: {
    id: '',
  },
  fetchingListStatus: {},
}

state.allList = [state.defaultList, state.loveList]


export default state
