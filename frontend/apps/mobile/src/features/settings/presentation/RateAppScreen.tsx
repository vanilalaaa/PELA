import React from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, InlineAlert, Mascot, StarRatingInput, TextArea } from '../../../core/ui/components';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { RATING_COMMENT_MAX } from '../application/settingsUseCases';
import { ratingAsksForComment, ratingLabelKey } from '../application/ratingLabels';
import { useRateAppViewModel } from './useRateAppViewModel';

/**
 * 49 Đánh giá PELA (Figma 667:25325; UC-28): hộp thoại mở đè lên màn trước. Chọn 1–5 sao; dưới 5 sao mời góp ý (tùy
 * chọn, ≤ 500 ký tự). Sau khi gửi hiện lời cảm ơn. Gửi cần mạng.
 */
export function RateAppScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const vm = useRateAppViewModel();
  const close = () => nav.goBack();
  const labelKey = ratingLabelKey(vm.stars);
  const sent = vm.phase === 'sent';

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.backdrop, { backgroundColor: theme.colors.scrim }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} importantForAccessibility="no" />
      <ScrollView contentContainerStyle={[styles.scroll, { padding: theme.spacing.screenGutter }]} keyboardShouldPersistTaps="handled" bounces={false}>
        <View
          accessibilityViewIsModal
          testID="rate-dialog"
          style={[styles.card, theme.elevation.lg, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.dialog }]}
        >
          <Mascot pose={sent ? 'celebrate' : 'wave'} width={sent ? 140 : 120} />
          {sent ? (
            <>
              <Text style={[theme.typeScale.h2, styles.center, { color: theme.colors.textPrimary }]} accessibilityRole="header">
                {t('settings.rating.sentTitle')}
              </Text>
              <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{t('settings.rating.sentBody')}</Text>
              <Button label={t('common.close')} size="lg" fullWidth onPress={close} testID="rate-close" />
            </>
          ) : (
            <>
              <Text style={[theme.typeScale.h2, styles.center, { color: theme.colors.textPrimary }]} accessibilityRole="header">
                {t('settings.rating.title')}
              </Text>
              <StarRatingInput
                value={vm.stars}
                onChange={vm.setStars}
                disabled={vm.phase === 'sending'}
                starLabel={(n, max) => t('settings.rating.starLabel', { value: n, max })}
                testID="rate-stars"
              />
              <Text
                style={[theme.typeScale.bodyStrong, styles.center, { color: labelKey ? theme.colors.textBrand : theme.colors.textSecondary }]}
                accessibilityLiveRegion="polite"
                numberOfLines={1}
                testID="rate-label"
              >
                {labelKey ? t(labelKey) : t('settings.rating.hint')}
              </Text>
              {ratingAsksForComment(vm.stars) ? (
                <View style={styles.full}>
                  <TextArea
                    value={vm.comment}
                    onChangeText={vm.setComment}
                    placeholder={t('settings.rating.commentPlaceholder')}
                    accessibilityLabel={t('settings.rating.commentLabel')}
                    maxLength={RATING_COMMENT_MAX}
                    counter={`${vm.comment.length}/${RATING_COMMENT_MAX}`}
                    minHeight={96}
                    disabled={vm.phase === 'sending'}
                  />
                </View>
              ) : null}
              {vm.phase === 'failed' ? (
                <View style={styles.full}>
                  <InlineAlert message={vm.offline ? t('settings.rating.offline') : t('settings.rating.failed')} testID="rate-error" />
                </View>
              ) : null}
              <View style={styles.full}>
                <Button
                  label={t('settings.rating.submit')}
                  size="lg"
                  fullWidth
                  disabled={!vm.canSubmit}
                  loading={vm.phase === 'sending'}
                  onPress={vm.submit}
                  testID="rate-submit"
                />
                <Button label={t('settings.rating.later')} variant="ghost" size="lg" fullWidth onPress={close} testID="rate-later" />
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  card: { width: '100%', maxWidth: 342, alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 },
  full: { alignSelf: 'stretch', gap: 8 },
  center: { textAlign: 'center' },
});
