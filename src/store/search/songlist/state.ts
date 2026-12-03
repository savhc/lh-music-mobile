import music from '@/utils/musicSdk'


// import { deduplicationList } from '@common/utils/renderer'

import { type ListInfo } from '@/store/songlist/state'
export type { ListInfoItem } from '@/store/songlist/state'

export type SearchListInfo = Omit<ListInfo, 'source' | 'maxPage'>


interface ListInfos extends Partial<Record<LH.OnlineSource, SearchListInfo>> {
  'all': SearchListInfo
}

export type Source = LH.OnlineSource | 'all'

export interface InitState {
  searchText: string
  source: Source
  sources: Source[]
  listInfos: ListInfos
  maxPages: Partial<Record<Source, number>>
}

const state: InitState = {
  searchText: '',
  source: 'kw',
  sources: [],
  listInfos: {
    all: {
      page: 1,
      limit: 15,
      total: 0,
      list: [],
      key: null,
      tagId: '',
      sortId: '',
    },
  },
  maxPages: {},
}

export const maxPages: Partial<Record<LH.OnlineSource, number>> = {}
for (const source of music.sources) {
  if (!music[source.id as LH.OnlineSource]?.songList?.search) continue
  state.sources.push(source.id as LH.OnlineSource)
  state.listInfos[source.id as LH.OnlineSource] = {
    page: 1,
    limit: 18,
    total: 0,
    list: [],
    key: null,
    tagId: '',
    sortId: '',
  }
  maxPages[source.id as LH.OnlineSource] = 0
}
state.sources.push('all')

export default state
