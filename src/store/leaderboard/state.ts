import music from '@/utils/musicSdk'

export declare type Source = LH.OnlineSource

export declare interface BoardItem {
  id: string
  name: string
  bangid: string
}
export declare interface Board {
  list: BoardItem[]
  source: LH.OnlineSource
}
type Boards = Partial<Record<LH.OnlineSource, Board>>

export declare interface ListDetailInfo {
  list: LH.Music.MusicInfoOnline[]
  total: number
  maxPage: number
  page: number
  source: LH.OnlineSource | null
  limit: number
  key: string | null
  id: string
}

export interface InitState {
  sources: LH.OnlineSource[]
  boards: Boards
  listDetailInfo: ListDetailInfo
}

const state: InitState = {
  sources: [],
  boards: {},
  listDetailInfo: {
    list: [],
    total: 0,
    page: 1,
    maxPage: 1,
    limit: 30,
    key: null,
    source: null,
    id: '',
  },
}

for (const source of music.sources) {
  if (!music[source.id as LH.OnlineSource]?.leaderboard?.getBoards) continue
  state.sources.push(source.id as LH.OnlineSource)
}


export default state
