import ChoosePath, { type ChoosePathType } from '@/components/common/ChoosePath'
import { LHM_FILE_EXT_RXP } from '@/config/constant'
import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { handleExport, handleImport, handleImportMediaFile } from './listAction'

export interface SelectInfo {
  listInfo: LH.List.MyListInfo
  // selectedList: LH.Music.MusicInfo[]
  index: number
  // listId: string
  // single: boolean
  action: 'import' | 'export' | 'selectFile'
}
const initSelectInfo = {}

// export interface ListImportExportProps {
//   // onRename: (listInfo: LH.List.UserListInfo) => void
//   // onImport: (index: number) => void
//   // onExport: (listInfo: LH.List.MyListInfo) => void
//   // onSync: (listInfo: LH.List.UserListInfo) => void
//   // onRemove: (listInfo: LH.List.MyListInfo) => void
// }
export interface ListImportExportType {
  import: (listInfo: LH.List.MyListInfo, index: number) => void
  export: (listInfo: LH.List.MyListInfo, index: number) => void
  selectFile: (listInfo: LH.List.MyListInfo, index: number) => void
}

export default forwardRef<ListImportExportType, {}>((props, ref) => {
  const [visible, setVisible] = useState(false)
  const choosePathRef = useRef<ChoosePathType>(null)
  const selectInfoRef = useRef<SelectInfo>((initSelectInfo as SelectInfo))
  // console.log('render import export')

  useImperativeHandle(ref, () => ({
    import(listInfo, index) {
      selectInfoRef.current = {
        action: 'import',
        listInfo,
        index,
      }
      if (visible) {
        choosePathRef.current?.show({
          title: global.i18n.t('list_import_part_desc'),
          dirOnly: false,
          filter: LHM_FILE_EXT_RXP,
        })
      } else {
        setVisible(true)
        requestAnimationFrame(() => {
          choosePathRef.current?.show({
            title: global.i18n.t('list_import_part_desc'),
            dirOnly: false,
            filter: LHM_FILE_EXT_RXP,
          })
        })
      }
    },
    export(listInfo, index) {
      selectInfoRef.current = {
        action: 'export',
        listInfo,
        index,
      }
      if (visible) {
        choosePathRef.current?.show({
          title: global.i18n.t('list_export_part_desc'),
          dirOnly: true,
          filter: LHM_FILE_EXT_RXP,
        })
      } else {
        setVisible(true)
        requestAnimationFrame(() => {
          choosePathRef.current?.show({
            title: global.i18n.t('list_export_part_desc'),
            dirOnly: true,
            filter: LHM_FILE_EXT_RXP,
          })
        })
      }
    },
    selectFile(listInfo, index) {
      selectInfoRef.current = {
        action: 'selectFile',
        listInfo,
        index,
      }
      if (visible) {
        choosePathRef.current?.show({
          title: global.i18n.t('list_select_local_file_desc'),
          dirOnly: true,
          isPersist: true,
        })
      } else {
        setVisible(true)
        requestAnimationFrame(() => {
          choosePathRef.current?.show({
            title: global.i18n.t('list_select_local_file_desc'),
            dirOnly: true,
            isPersist: true,
          })
        })
      }
    },
  }))


  const onConfirmPath = (path: string) => {
    switch (selectInfoRef.current.action) {
      case 'import':
        handleImport(path, selectInfoRef.current.index)
        break
      case 'export':
        handleExport(selectInfoRef.current.listInfo, path)
        break
      case 'selectFile':
        void handleImportMediaFile(selectInfoRef.current.listInfo, path)
        break
    }
  }

  return (
    visible
      ? <ChoosePath ref={choosePathRef} onConfirm={onConfirmPath} />
      : null
  )
})
