import React, { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BottomSheet, Button, ConfirmDialog, IconButton, InlineAlert, Input, Mascot, Screen, Tabs, Tag } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { LearningStateView, StaleNotice } from '../../roadmap/presentation/LearningStates';
import { relationAction } from '../application/socialRules';
import type { UserCard } from '../application/types';
import { RowCard, SocialToastView, UserRow } from './SocialParts';
import { useFriendsViewModel } from './useSocialViewModels';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * 34 Bạn bè + 34b Lời mời (Figma 661:21127, 662:24319; UC-05). Hai tab: danh sách bạn có tìm kiếm theo tên/ID
 * (không phân biệt dấu) và lời mời nhận / đã gửi. Hủy kết bạn có xác nhận, im lặng với người kia. Thao tác ghi cần
 * mạng; danh sách xem được offline từ ảnh chụp.
 */
export function FriendsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootStackParamList, 'Friends'>>();
  const vm = useFriendsViewModel(route.params?.tab ?? 'friends');
  const [menuFor, setMenuFor] = useState<UserCard | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<UserCard | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  if (vm.status !== 'ready') {
    return (
      <Screen edges={['bottom']}>
        <LearningStateView
          kind={vm.status}
          onRetry={() => void vm.refresh()}
          offlineBody={t('friends.offlineBody')}
        />
      </Screen>
    );
  }

  const openProfile = (card: UserCard) => nav.navigate('UserProfile', { userId: card.userId });

  const resultTrailing = (card: UserCard) => {
    switch (relationAction(card.relation)) {
      case 'friends':
        return <Tag label={t('friends.action.friends')} tone="mint" selected />;
      case 'cancel':
        return <Tag label={t('friends.action.sent')} />;
      case 'accept':
        return <Button size="sm" label={t('friends.action.accept')} disabled={!vm.canWrite} onPress={() => vm.act(card)} testID={`friend-accept-${card.userId}`} />;
      default:
        return <Button size="sm" variant="soft" label={t('friends.action.add')} disabled={!vm.canWrite} onPress={() => vm.act(card)} testID={`friend-add-${card.userId}`} />;
    }
  };

  const friendsTab = (
    <>
      <Input
        value={vm.query}
        onChangeText={vm.setQuery}
        placeholder={t('friends.searchPlaceholder')}
        accessibilityLabel={t('friends.searchPlaceholder')}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        renderLeftIcon={(c, s) => <UIIcon name="Search" size={s * 0.9} color={c} />}
        trailing={
          vm.query.length > 0 ? (
            <Pressable onPress={() => vm.setQuery('')} accessibilityRole="button" accessibilityLabel={t('friends.searchClear')} hitSlop={10} testID="friends-search-clear">
              <UIIcon name="Close" size={18} color={theme.colors.iconDefault} />
            </Pressable>
          ) : undefined
        }
        testID="friends-search"
      />
      {vm.query.trim().length > 0 ? (
        !vm.searching ? (
          <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>{t('friends.searchHint')}</Text>
        ) : !vm.online ? (
          <InlineAlert tone="info" message={t('friends.searchOffline')} testID="friends-search-offline" />
        ) : vm.results.status === 'loading' ? (
          <ActivityIndicator color={theme.colors.bgPrimary} style={styles.loading} />
        ) : vm.results.status === 'error' ? (
          <InlineAlert message={t('friends.error.unknown')} />
        ) : vm.results.items.length === 0 ? (
          <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]} testID="friends-search-empty">
            {t('friends.searchEmpty')}
          </Text>
        ) : (
          <RowCard>
            {vm.results.items.map((card) => (
              <UserRow key={card.userId} card={card} onPress={() => openProfile(card)} trailing={resultTrailing(card)} testID={`friend-result-${card.userId}`} />
            ))}
          </RowCard>
        )
      ) : vm.friends.length === 0 ? (
        <View style={styles.empty}>
          <Mascot pose="reassure" width={100} />
          <Text style={[theme.typeScale.h3, styles.center, { color: theme.colors.textPrimary }]}>{t('friends.emptyTitle')}</Text>
          <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{t('friends.emptyBody')}</Text>
        </View>
      ) : (
        <RowCard>
          {vm.friends.map((card) => (
            <UserRow
              key={card.userId}
              card={card}
              onPress={() => openProfile(card)}
              trailing={
                <IconButton
                  variant="ghost"
                  size="md"
                  accessibilityLabel={t('friends.menu.for', { name: card.fullName })}
                  renderIcon={(c, s) => <UIIcon name="MenuDots" size={s} color={c} />}
                  onPress={() => setMenuFor(card)}
                  testID={`friend-menu-${card.userId}`}
                />
              }
              testID={`friend-row-${card.userId}`}
            />
          ))}
        </RowCard>
      )}
    </>
  );

  const section = (title: string) => (
    <Text style={[theme.typeScale.captionBold, styles.eyebrow, { color: theme.colors.textTertiary }]} accessibilityRole="header">
      {title}
    </Text>
  );

  const requestsTab = (
    <>
      {section(t('friends.received', { count: vm.incoming.length }))}
      {vm.incoming.length === 0 ? (
        <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t('friends.emptyReceived')}</Text>
      ) : (
        <RowCard>
          {vm.incoming.map((r) => (
            <UserRow
              key={r.requestId}
              card={r.user}
              onPress={() => openProfile(r.user)}
              below={
                <View style={styles.requestActions}>
                  <View style={styles.flex}>
                    <Button label={t('friends.action.accept')} size="sm" fullWidth disabled={!vm.canWrite} onPress={() => vm.respond(r.requestId, true)} testID={`request-accept-${r.requestId}`} />
                  </View>
                  <View style={styles.flex}>
                    <Button label={t('friends.action.reject')} size="sm" variant="ghost" fullWidth disabled={!vm.canWrite} onPress={() => vm.respond(r.requestId, false)} testID={`request-reject-${r.requestId}`} />
                  </View>
                </View>
              }
              testID={`request-row-${r.requestId}`}
            />
          ))}
        </RowCard>
      )}
      {section(t('friends.sentTitle', { count: vm.outgoing.length }))}
      {vm.outgoing.length === 0 ? (
        <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t('friends.emptySent')}</Text>
      ) : (
        <RowCard>
          {vm.outgoing.map((r) => (
            <UserRow
              key={r.requestId}
              card={r.user}
              onPress={() => openProfile(r.user)}
              trailing={
                <Button size="sm" variant="secondary" label={t('friends.action.cancelRequest')} disabled={!vm.canWrite} onPress={() => vm.cancelRequest(r.requestId)} testID={`request-cancel-${r.requestId}`} />
              }
              testID={`request-sent-${r.requestId}`}
            />
          ))}
        </RowCard>
      )}
    </>
  );

  return (
    <View style={styles.flex}>
      <Screen
        edges={['bottom']}
        contentStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              try {
                await vm.refresh();
              } finally {
                setRefreshing(false);
              }
            }}
            tintColor={theme.colors.bgPrimary}
            colors={[theme.colors.bgPrimary]}
          />
        }
      >
        {vm.stale ? <StaleNotice online={vm.online} onRetry={() => void vm.refresh()} /> : null}
        {!vm.online ? <InlineAlert tone="info" message={t('friends.write')} testID="friends-offline" /> : null}
        <Tabs
          items={[
            { key: 'friends', label: t('friends.tabFriends', { count: vm.friends.length }) },
            { key: 'requests', label: t('friends.tabRequests', { count: vm.incoming.length }) },
          ]}
          value={vm.tab}
          onChange={vm.setTab}
          testID="friends-tabs"
        />
        {vm.tab === 'friends' ? friendsTab : requestsTab}
      </Screen>

      <BottomSheet visible={menuFor !== null} onClose={() => setMenuFor(null)}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 8 }]}>
          <Text style={[theme.typeScale.h3, { color: theme.colors.textPrimary }]} accessibilityRole="header">
            {menuFor?.fullName}
          </Text>
          <Button
            label={t('friends.menu.view')}
            variant="soft"
            fullWidth
            onPress={() => {
              const c = menuFor;
              setMenuFor(null);
              if (c) openProfile(c);
            }}
            testID="friend-menu-view"
          />
          <Button
            label={t('friends.menu.remove')}
            variant="danger"
            fullWidth
            disabled={!vm.canWrite}
            onPress={() => {
              setConfirmRemove(menuFor);
              setMenuFor(null);
            }}
            testID="friend-menu-remove"
          />
        </View>
      </BottomSheet>

      <ConfirmDialog
        visible={confirmRemove !== null}
        title={t('friends.remove.title', { name: confirmRemove?.fullName ?? '' })}
        message={t('friends.remove.message', { name: confirmRemove?.fullName ?? '' })}
        cancelLabel={t('friends.remove.keep')}
        confirmLabel={t('friends.remove.confirm')}
        destructive
        renderIcon={(c, s) => <UIIcon name="Logout" size={s} color={c} />}
        onCancel={() => setConfirmRemove(null)}
        onConfirm={() => {
          const c = confirmRemove;
          setConfirmRemove(null);
          if (c) vm.removeFriend(c.userId);
        }}
        testID="friend-remove-dialog"
      />
      <SocialToastView toast={vm.toast} onHide={vm.clearToast} testID="friends-toast" />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  content: { gap: 12 },
  loading: { paddingVertical: 24 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 32 },
  eyebrow: { textTransform: 'uppercase', marginTop: 4 },
  requestActions: { flexDirection: 'row', gap: 12, paddingLeft: 56 },
  sheet: { gap: 12 },
});
