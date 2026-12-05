import { memo } from 'react'
import { View } from 'react-native'

import CheckBoxItem from '../../components/CheckBoxItem'
import { createStyle } from '@/utils/tools'
import { useI18n } from '@/lang'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'
import { getTheme } from '@/theme/themes'
import { applyTheme } from '@/core/theme'

export default memo(() => {
  const t = useI18n()
  const isOledBlack = useSettingValue('theme.oledBlack')
  const setOledBlack = (enabled: boolean) => {
    updateSetting({ 'theme.oledBlack': enabled })
    // 背景色由主题构建阶段决定，改完开关要重新应用一次
    void getTheme().then(applyTheme)
  }

  return (
    <View style={styles.content}>
      <CheckBoxItem check={isOledBlack} label={t('setting_basic_theme_oled_black')} onChange={setOledBlack} />
    </View>
  )
})

const styles = createStyle({
  content: {
    marginTop: 5,
  },
})
