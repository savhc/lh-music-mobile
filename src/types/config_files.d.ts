declare namespace LH {
  namespace ConfigFile {
    interface MyListInfoPart {
      type: 'playListPart_v2'
      data: LH.List.MyDefaultListInfoFull | LH.List.MyLoveListInfoFull | LH.List.UserListInfoFull
    }

  }
}
