import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { rankTiers } from '../theme/tokens';
import { useTheme } from '../theme';
import { PelaIcon } from '../icons';
import { avatarToneFor } from '../logic/avatarTone';
import { Avatar } from './Avatar';
import { LeaderboardStars, type LeaderboardPerson } from './LeaderboardRow';

/** Huy chương theo hạng: vàng tier 3, bạc tier 2, đồng tier 1. */
const medal = (rank: number) => rankTiers[rank === 1 ? 3 : rank === 2 ? 2 : 1];
/** Bục theo vị trí: giữa cao 92, trái 60, phải 44. */
const PEDESTAL = [92, 60, 44];

/** Bục top 3 (LeaderboardPodium 582:14293): người đứng đầu ở giữa có vương miện; `people` theo thứ tự xếp hạng. */
export function LeaderboardPodium({ people, testID }: { people: LeaderboardPerson[]; testID?: string }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const slots = [1, 0, 2];
  return (
    <View style={styles.podium} testID={testID}>
      {slots.map((i) => {
        const p = people[i];
        if (!p) return <View key={i} style={styles.place} />;
        const first = i === 0;
        const m = medal(p.rank);
        return (
          <Pressable
            key={i}
            style={styles.place}
            onPress={p.onPress}
            disabled={!p.onPress}
            testID={p.testID}
            accessibilityRole={p.onPress ? 'button' : undefined}
            accessibilityLabel={[t('ui.leaderboard.row', { rank: p.rank, name: p.name, stars: p.stars }), p.isMe ? t('ui.leaderboard.you') : null, p.badgeLabel]
              .filter(Boolean)
              .join(', ')}
          >
            {first ? <PelaIcon name="Crown" size={32} /> : null}
            <View>
              <Avatar name={p.name} size={first ? 76 : 56} tone={avatarToneFor(p.name)} source={p.avatarUrl ? { uri: p.avatarUrl } : undefined} />
              <View style={[styles.medal, { backgroundColor: m.fill, borderColor: theme.colors.bgSurface }]}>
                <Text style={[theme.typeScale.captionBold, { color: m.ink }]}>{p.rank}</Text>
              </View>
            </View>
            <Text style={[theme.typeScale.bodyStrong, styles.name, { color: theme.colors.textPrimary }]} numberOfLines={3}>
              {p.name}
              {p.isMe ? <Text style={{ color: theme.colors.textBrand }}>{` ${t('ui.leaderboard.you')}`}</Text> : null}
            </Text>
            {p.badges ? <View style={styles.badges}>{p.badges}</View> : null}
            <LeaderboardStars value={p.stars} small />
            <View
              style={[styles.pedestal, { height: PEDESTAL[i], backgroundColor: first ? theme.colors.starBg : theme.colors.bgPrimarySubtle }]}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  place: { flex: 1, alignItems: 'center', gap: 4 },
  medal: { position: 'absolute', right: -4, bottom: -4, width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  name: { textAlign: 'center', alignSelf: 'stretch' },
  badges: { flexDirection: 'row', gap: 2 },
  pedestal: { alignSelf: 'stretch', borderTopLeftRadius: 16, borderTopRightRadius: 16 },
});
