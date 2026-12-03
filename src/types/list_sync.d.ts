declare namespace LH {

  namespace Sync {
    namespace List {
      interface ListInfo {
        lastSyncDate?: number
        snapshotKey: string
      }

      interface SyncActionBase <A> {
        action: A
      }
      interface SyncActionData<A, D> extends SyncActionBase<A> {
        data: D
      }
      type SyncAction<A, D = undefined> = D extends undefined ? SyncActionBase<A> : SyncActionData<A, D>
      type ActionList = SyncAction<'list_data_overwrite', LH.List.ListActionDataOverwrite>
      | SyncAction<'list_create', LH.List.ListActionAdd>
      | SyncAction<'list_remove', LH.List.ListActionRemove>
      | SyncAction<'list_update', LH.List.ListActionUpdate>
      | SyncAction<'list_update_position', LH.List.ListActionUpdatePosition>
      | SyncAction<'list_music_add', LH.List.ListActionMusicAdd>
      | SyncAction<'list_music_move', LH.List.ListActionMusicMove>
      | SyncAction<'list_music_remove', LH.List.ListActionMusicRemove>
      | SyncAction<'list_music_update', LH.List.ListActionMusicUpdate>
      | SyncAction<'list_music_update_position', LH.List.ListActionMusicUpdatePosition>
      | SyncAction<'list_music_overwrite', LH.List.ListActionMusicOverwrite>
      | SyncAction<'list_music_clear', LH.List.ListActionMusicClear>

      type ListData = Omit<LH.List.ListDataFull, 'tempList'>
      type SyncMode = 'merge_local_remote'
      | 'merge_remote_local'
      | 'overwrite_local_remote'
      | 'overwrite_remote_local'
      | 'overwrite_local_remote_full'
      | 'overwrite_remote_local_full'
      // | 'none'
      | 'cancel'
    }


  }
}
