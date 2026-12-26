import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Controller } from 'react-hook-form';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useNavigation, type NavigationAction } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Avatar, BottomSheet, Button, ConfirmDialog, InlineAlert, Input, Screen, Toast } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { waitLeft } from '../../../core/application/countdown';
import type { RootStackParamList } from '../../../app/navigation/types';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { FULL_NAME_MAX } from '../application/profileUseCases';
import type { FieldSaveError, ProfileField } from '../application/types';
import { useEditProfileViewModel } from './useProfileViewModels';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * 43 Sửa hồ sơ (Figma 669:27625, 43b 669:28225, toast 669:28120; UC-04, BR-32). Hạn đổi và số ngày chờ do
 * server trả; còn hạn thì ô khoá + ngày được đổi (E2). Lưu có xác nhận số ngày chờ; chỉ gửi trường đã đổi.
 * Ảnh mới chọn chỉ xem trước, tải lên khi bấm "Lưu thay đổi" (GAP-144).
 */
export function EditProfileScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const vm = useEditProfileViewModel();
  const insets = useSafeAreaInsets();
  const [sheet, setSheet] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<NavigationAction | null>(null);
  const dirtyRef = useRef(vm.dirty);
  useEffect(() => {
    dirtyRef.current = vm.dirty;
  }, [vm.dirty]);

  // Back khi còn thay đổi chưa lưu → hỏi bỏ thay đổi.
  useEffect(
    () =>
      nav.addListener('beforeRemove', (e) => {
        if (!dirtyRef.current) return;
        e.preventDefault();
        setPendingLeave(e.data.action);
      }),
    [nav],
  );

  const p = vm.profile;
  if (!p) {
    return (
      <Screen edges={['bottom']}>
        <LearningStateView kind={vm.status === 'ready' ? 'loading' : vm.status} onRetry={() => void vm.retry()} offlineBody={t('profile.offlineBody')} />
      </Screen>
    );
  }

  /** "Có thể đổi lại sau n ngày / n giờ nữa" (làm tròn lên, dưới 1 ngày tính giờ). */
  const waitText = (iso: string | null) => {
    const w = waitLeft(iso, vm.now);
    return w ? t(w.unit === 'days' ? 'editProfile.lockedUntil' : 'editProfile.lockedHours', { count: w.count }) : '';
  };
  const fieldLabel = (f: ProfileField) => t(`editProfile.fieldName.${f}`);
  const clientError = (f: ProfileField, key?: string) =>
    key ? t(`editProfile.error.${key}`, { field: fieldLabel(f), max: p.usernameMaxLength }) : undefined;
  const serverError = (f: ProfileField, e?: FieldSaveError) => {
    if (!e) return undefined;
    if (e.kind === 'cooldown') return waitText(e.nextChangeAt) || t('editProfile.error.unknown');
    return t(`editProfile.error.${e.kind}`, { field: fieldLabel(f) });
  };

  const field = (name: ProfileField, lockedUntil: string | null, days: number) => (
    <Controller
      control={vm.control}
      name={name}
      render={({ field: f, fieldState }) => {
        const error = clientError(name, fieldState.error?.message) ?? serverError(name, vm.saveErrors[name]);
        const locked = lockedUntil !== null;
        return (
          <View style={styles.field}>
            <Input
              ref={f.ref}
              testID={`edit-${name}`}
              label={t(`editProfile.${name}`)}
              placeholder={name === 'username' ? t('editProfile.usernamePlaceholder') : undefined}
              value={f.value}
              onChangeText={(v) => {
                f.onChange(v);
                vm.clearSaveError(name);
              }}
              onBlur={f.onBlur}
              disabled={locked || vm.saving || vm.uploading}
              maxLength={name === 'fullName' ? FULL_NAME_MAX : p.usernameMaxLength}
              autoCapitalize={name === 'username' ? 'none' : 'words'}
              autoCorrect={false}
              autoComplete={name === 'fullName' ? 'name' : 'username'}
              returnKeyType="done"
              errorMessage={error}
              renderLeftIcon={(c, size) =>
                name === 'fullName' ? (
                  <PelaIcon name="Profile" size={size * 0.83} state="inactive" />
                ) : (
                  <UIIcon name="At" size={size * 0.83} color={c} />
                )
              }
            />
            {!error ? (
              <View style={styles.hintRow}>
                <UIIcon name={locked ? 'Lock' : 'Restart'} size={14} color={locked ? theme.colors.warnFg : theme.colors.textTertiary} />
                <Text
                  style={[locked ? theme.typeScale.captionBold : theme.typeScale.caption, styles.flex, { color: locked ? theme.colors.warnFg : theme.colors.textTertiary }]}
                  testID={`edit-${name}-hint`}
                >
                  {locked ? waitText(lockedUntil) : t('editProfile.hint', { count: days })}
                </Text>
              </View>
            ) : null}
          </View>
        );
      }}
    />
  );

  const confirmMessage = (() => {
    const c = vm.confirm ?? [];
    if (c.length === 2) {
      return t('editProfile.confirmBoth', { nameDays: c[0]?.days, usernameDays: c[1]?.days });
    }
    const one = c[0];
    return one ? t('editProfile.confirmOne', { field: fieldLabel(one.field), days: one.days }) : '';
  })();

  return (
    <View style={styles.flex}>
      <Screen
        edges={['bottom']}
        contentStyle={styles.content}
        footer={
          <Button
            label={t('editProfile.save')}
            size="lg"
            fullWidth
            disabled={!vm.canSave}
            loading={vm.saving}
            onPress={vm.save}
            testID="edit-save"
          />
        }
      >
        {!vm.online ? <InlineAlert tone="info" message={t('editProfile.offline')} testID="edit-offline" /> : null}

        {/* Avatar 96 + nút máy ảnh; 43b đang tải lên */}
        <View style={styles.avatarBlock}>
          <View>
            <Avatar
              name={p.fullName}
              tone="lilac"
              size={112}
              source={vm.pendingAvatarUri ? { uri: vm.pendingAvatarUri } : p.avatarUrl ? { uri: p.avatarUrl } : undefined}
            />
            {vm.uploading || vm.preparing ? (
              <View style={[styles.uploading, { backgroundColor: theme.colors.textPrimary }]}>
                <ActivityIndicator color={theme.colors.textOnPrimary} size="large" />
              </View>
            ) : (
              <Pressable
                onPress={() => setSheet(true)}
                disabled={!vm.online || vm.saving}
                accessibilityRole="button"
                accessibilityLabel={t('editProfile.changeAvatar')}
                accessibilityState={{ disabled: !vm.online || vm.saving }}
                hitSlop={8}
                style={[
                  styles.camera,
                  theme.elevation.sm,
                  { backgroundColor: theme.colors.bgPrimary, borderColor: theme.colors.bgSurface, opacity: vm.online ? 1 : 0.5 },
                ]}
                testID="edit-avatar"
              >
                <UIIcon name="Camera" size={18} color={theme.colors.textOnPrimary} />
              </Pressable>
            )}
          </View>
          {vm.uploading ? (
            <Text style={[theme.typeScale.caption, styles.center, { color: theme.colors.textLink }]} accessibilityLiveRegion="polite">
              {t('editProfile.uploading')}
            </Text>
          ) : null}
        </View>
        {!vm.uploading ? (
          <Text
            style={[theme.typeScale.captionBold, styles.center, { color: vm.pendingAvatarUri ? theme.colors.textLink : theme.colors.textTertiary }]}
            accessibilityLiveRegion="polite"
            testID="edit-avatar-hint"
          >
            {t(vm.pendingAvatarUri ? 'editProfile.avatarPending' : 'editProfile.avatarHint')}
          </Text>
        ) : null}
        {vm.avatarError ? (
          <InlineAlert
            message={t(`editProfile.avatarError.${vm.avatarError}`)}
            action={
              vm.avatarError === 'denied' ? (
                <Button size="sm" variant="ghost" label={t('editProfile.openSettings')} onPress={() => void Linking.openSettings()} />
              ) : undefined
            }
            testID="edit-avatar-error"
          />
        ) : null}

        {field('fullName', vm.fullNameLockedUntil, p.fullNameCooldownDays)}
        {field('username', vm.usernameLockedUntil, p.usernameCooldownDays)}
      </Screen>

      <BottomSheet visible={sheet} onClose={() => setSheet(false)}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 8 }]}>
          <Text style={[theme.typeScale.h3, { color: theme.colors.textPrimary }]} accessibilityRole="header">
            {t('editProfile.sheetTitle')}
          </Text>
          <Button
            label={t('editProfile.fromLibrary')}
            variant="soft"
            fullWidth
            onPress={() => {
              setSheet(false);
              void vm.pickAvatar('library');
            }}
            testID="edit-avatar-library"
          />
          <Button
            label={t('editProfile.fromCamera')}
            variant="soft"
            fullWidth
            renderLeftIcon={(c, s) => <UIIcon name="Camera" size={s} color={c} />}
            onPress={() => {
              setSheet(false);
              void vm.pickAvatar('camera');
            }}
            testID="edit-avatar-camera"
          />
        </View>
      </BottomSheet>

      <ConfirmDialog
        visible={vm.confirm !== null}
        title={t('editProfile.confirmTitle')}
        message={confirmMessage}
        cancelLabel={t('common.cancel')}
        confirmLabel={t('editProfile.save')}
        onCancel={vm.cancelConfirm}
        onConfirm={vm.confirmSave}
        renderIcon={(c, sz) => <UIIcon name="Save" size={sz} color={c} />}
        testID="edit-confirm"
      />
      <ConfirmDialog
        visible={pendingLeave !== null}
        title={t('editProfile.discardTitle')}
        message={t('editProfile.discardMessage')}
        cancelLabel={t('editProfile.keepEditing')}
        confirmLabel={t('editProfile.discard')}
        destructive
        renderIcon={(c, sz) => <UIIcon name="Trash" size={sz} color={c} />}
        onCancel={() => setPendingLeave(null)}
        onConfirm={() => {
          const action = pendingLeave;
          setPendingLeave(null);
          dirtyRef.current = false;
          if (action) nav.dispatch(action);
        }}
        testID="edit-discard"
      />
      {vm.toast ? <Toast message={t('editProfile.saved')} nonce={vm.toast.nonce} onHide={vm.clearToast} testID="edit-toast" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  content: { gap: 16 },
  avatarBlock: { alignItems: 'center', gap: 10, paddingTop: 8 },
  camera: { position: 'absolute', right: 0, bottom: 2, width: 38, height: 38, borderRadius: 19, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  uploading: { position: 'absolute', top: 0, left: 0, width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center' },
  field: { gap: 6 },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sheet: { gap: 12 },
});
