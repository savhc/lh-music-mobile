// Support qualitys: 128k 320k flac wav

const sources: Array<{
  id: string
  name: string
  disabled: boolean
  supportQualitys: Partial<Record<LH.OnlineSource, LH.Quality[]>>
}> = [
]

export default sources
