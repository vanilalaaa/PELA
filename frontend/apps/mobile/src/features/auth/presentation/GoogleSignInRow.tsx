import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SocialButton } from '../../../core/ui/components';
import { AuthAlert } from './AuthAlert';
import type { useGoogleLogin } from './useGoogleLogin';

/**
 * Nút Google và lỗi của nó (GAP-133: Figma không có trạng thái đang xử lý và lỗi): lỗi hiện ngay trên nút để người dùng
 * thấy ở chỗ vừa bấm. Chưa cấu hình Google (chế độ API thiếu Web Client ID) thì nút tắt, nhãn "chưa hỗ trợ" (GAP-25).
 */
export function GoogleSignInRow({ google, testID }: { google: ReturnType<typeof useGoogleLogin>; testID: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.stack}>
      {google.alert ? <AuthAlert alert={google.alert} /> : null}
      <View style={styles.row}>
        <SocialButton
          provider="google"
          label="Google"
          disabled={!google.available}
          loading={google.pending}
          accessibilityLabel={!google.available ? t('auth.googleUnavailable') : google.pending ? t('auth.googleSigningIn') : t('auth.googleSignIn')}
          onPress={() => void google.start()}
          testID={testID}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  row: { flexDirection: 'row' },
});
