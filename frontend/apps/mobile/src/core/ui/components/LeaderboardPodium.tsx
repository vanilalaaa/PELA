import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';
import { PelaIcon } from '../icons';
import { avatarToneFor } from '../logic/avatarTone';
import { Avatar } from './Avatar';
import { LeaderboardStars, type LeaderboardPerson } from './LeaderboardRow';
import { TierChip } from './TierChip';

/** Chiều cao cả khối bục (gồm nắp) theo vị trí: giữa 168, trái 132, phải 112. */
const PEDESTAL = [168, 132, 112];
/** Nắp bục: mặt trên sáng hơn, rộng hơn thân mỗi bên 4dp để thành khối 3D. */
const LID = 18;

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
        const m = theme.componentColors.podium[p.rank === 1 ? 'gold' : p.rank === 2 ? 'silver' : 'bronze'];
        return (
          <Pressable
            key={i}
            style={styles.place}
            onPress={p.onPress}
            disabled={!p.onPress}
            testID={p.testID}
            accessibilityRole={p.onPress ? 'button' : undefined}
            accessibilityLabel={[t(p.period === 'weekly' ? 'ui.leaderboard.rowWeekly' : 'ui.leaderboard.row', { rank: p.rank, name: p.name, stars: p.stars }), p.isMe ? t('ui.leaderboard.you') : null, p.level ? t('home.tierA11y', { tier: t(`cefr.tier.${p.level}`) }) : null]
              .filter(Boolean)
              .join(', ')}
          >
            {first ? <PelaIcon name="Crown" size={32} color={theme.componentColors.podium.gold.fill} /> : null}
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
            {p.level ? <TierChip level={p.level} center /> : null}
            <View style={[styles.block, { height: PEDESTAL[i] }]}>
              <View style={[styles.lid, { backgroundColor: m.fill }]}>
                <View style={[StyleSheet.absoluteFill, styles.lidShine, { backgroundColor: theme.componentColors.progress.highlight }]} />
              </View>
              <View style={[styles.face, { backgroundColor: m.fill }]}>
                <View style={[styles.underLid, { backgroundColor: theme.colors.scrim }]} />
                <View style={[styles.side, { backgroundColor: theme.colors.scrim }]} />
                <Text style={[theme.typeScale.h1, { color: m.ink }]}>{p.rank}</Text>
                <View style={[styles.starPill, { backgroundColor: theme.colors.bgSurface }]}>
                  <LeaderboardStars value={p.stars} small />
                </View>
              </View>
            </View>
            <View style={[styles.ground, { backgroundColor: theme.colors.scrim }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 4 },
  place: { flex: 1, alignItems: 'center', gap: 4 },
  medal: { position: 'absolute', right: -4, bottom: -4, width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  name: { textAlign: 'center', alignSelf: 'stretch' },
  block: { alignSelf: 'stretch' },
  lid: { position: 'absolute', top: 0, left: -4, right: -4, height: LID, borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, overflow: 'hidden', zIndex: 1 },
  lidShine: { opacity: 0.9 },
  face: { flex: 1, marginTop: LID - 2, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 12, gap: 6, overflow: 'hidden', borderBottomLeftRadius: 6, borderBottomRightRadius: 6 },
  underLid: { position: 'absolute', top: 0, left: 0, right: 0, height: 8, opacity: 0.12 },
  side: { position: 'absolute', top: 0, bottom: 0, right: 0, width: 14, opacity: 0.18 },
  starPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  ground: { alignSelf: 'stretch', height: 8, marginTop: -2, marginHorizontal: 6, borderRadius: 999, opacity: 0.1 },
});
