import { memo, useRef } from 'react'
import { View } from 'react-native'

import SubTitle from '../../components/SubTitle'
import Button from '../../components/Button'
import Text from '@/components/common/Text'
import FileSelect, { type FileSelectType } from '@/components/common/FileSelect'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'
import { getMusicDownloadDirectoryPath } from '@/utils/fs'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'

export default memo(() => {
  const t = useI18n()
  const fileSelectRef = useRef<FileSelectType>(null)
  const savePath = useSettingValue('download.savePath')
  const currentPath = savePath.trim() || getMusicDownloadDirectoryPath()

  const handleSelectPath = () => {
    fileSelectRef.current?.show({
      title: t('download_save_path_select'),
      dirOnly: true,
    }, (path) => {
      updateSetting({ 'download.savePath': path })
    })
  }

  const handleReset = () => {
    updateSetting({ 'download.savePath': '' })
  }

  return (
    <SubTitle title={t('download_save_path_title')}>
      <View style={styles.container}>
        <Text style={styles.pathText} selectable>{currentPath}</Text>
        <View style={styles.actions}>
          <Button onPress={handleSelectPath}>{t('download_save_path_select')}</Button>
          <Button onPress={handleReset}>{t('download_save_path_reset')}</Button>
        </View>
      </View>
      <FileSelect ref={fileSelectRef} />
    </SubTitle>
  )
})

const styles = createStyle({
  container: {
    paddingRight: 15,
  },
  pathText: {
    marginBottom: 10,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
})
