import React, { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../../core/ui/theme';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import {
  AnswerOption,
  AssistantPromptCard,
  Avatar,
  Badge,
  BottomNav,
  Card,
  Chip,
  IconCircle,
  InlineBlank,
  LeaderboardPodium,
  LeaderboardRow,
  ModeCard,
  PlayButton,
  ProgressBar,
  SettingsGroup,
  SettingsRow,
  SettingsSwitchRow,
  StarRatingInput,
  StreakRestoreCard,
  StreakWeek,
  TimePickerSheet,
  TonePill,
  SpeedToggle,
  StarRating,
  StatPill,
  Tabs,
  Tag,
  TranscriptToggle,
  WordChip,
  type AnswerOptionState,
  type AvatarSize,
  type AvatarTone,
  type BadgeTone,
  type BottomNavTab,
  type CardTone,
  type ChipTone,
  type IconCircleSize,
  type IconCircleTone,
  type ProgressTone,
  type TagTone,
  Screen,
} from '../../../core/ui/components';
import { AnswerSheetSection } from './AnswerSheetSection';
import { Caption, Row, Section } from './Section';

const TAG_TONES: TagTone[] = ['blue', 'amber', 'mint', 'coral'];
const CHIP_TONES: ChipTone[] = ['neutral', 'sky', 'mint', 'amber', 'coral'];
const BADGE_TONES: BadgeTone[] = ['blue', 'coral', 'mint', 'amber', 'soft', 'neutral'];
const AVATAR_TONES: AvatarTone[] = ['blue', 'amber', 'mint', 'coral', 'lilac'];
const AVATAR_SIZES: AvatarSize[] = [32, 44, 56, 72];
const CIRCLE_TONES: IconCircleTone[] = ['blue', 'sky', 'amber', 'coral', 'mint', 'lilac', 'streak', 'neutral'];
const CIRCLE_SIZES: IconCircleSize[] = ['xs', 'sm', 'md', 'lg', 'xl'];
const CARD_TONES: CardTone[] = ['white', 'blue', 'sky', 'amber', 'coral', 'mint', 'lilac'];
const PROGRESS_TONES: ProgressTone[] = ['blue', 'amber', 'mint', 'coral', 'streak'];
const ANSWER_STATES: AnswerOptionState[] = ['idle', 'selected', 'correct', 'wrong', 'disabled'];

/** DevUiKit · Đợt 2: hiển thị. Chỉ có trong bản dev. */
export function DisplayPage() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [tags, setTags] = useState<Record<TagTone, boolean>>({ blue: true, amber: true, mint: false, coral: false });
  const [tab2, setTab2] = useState<'vocab' | 'grammar'>('vocab');
  const [tab3, setTab3] = useState<'vocab' | 'grammar' | 'listening'>('grammar');
  const [nav, setNav] = useState<BottomNavTab>('home');
  const [answer, setAnswer] = useState<string | null>('B');
  const [rate, setRate] = useState(1);
  const [chip, setChip] = useState<string | null>('flight');
  const tabItems = [
    { key: 'vocab', label: t('uiKit.tabVocab') },
    { key: 'grammar', label: t('uiKit.tabGrammar') },
    { key: 'listening', label: t('uiKit.tabListening') },
  ] as const;

  return (
    <Screen edges={['bottom']} contentStyle={{ gap: theme.spacing.xl }}>
      <Section title="LeaderboardPodium / Row">
        <LeaderboardPodium
          people={[
            { rank: 1, name: 'Bảo Ngọc', avatarUrl: null, stars: 1980 },
            { rank: 2, name: 'Hà An', avatarUrl: null, stars: 1640 },
            { rank: 3, name: 'Minh Khoa', avatarUrl: null, stars: 1410 },
          ]}
        />
        <LeaderboardRow rank={4} name="Linh" avatarUrl={null} stars={1250} isMe />
        <LeaderboardRow rank={5} name="Quang Huy" avatarUrl={null} stars={1120} />
      </Section>

      <Section title="ModeCard">
        <ModeCard
          tone="amber"
          icon={<PelaIcon name="Bolt" size={48} />}
          title={t('practiceHub.challenge.title.daily')}
          subtitle={t('practiceHub.challenge.maxStars', { count: 5 })}
          detail={t('practiceHub.challenge.due', { count: 8 })}
          chip={t('practiceHub.challenge.new')}
          onPress={() => undefined}
        />
        <ModeCard
          tone="sky"
          icon={<PelaIcon name="Listening" size={48} />}
          title={t('practiceHub.listening.title')}
          subtitle={t('practiceHub.listening.subtitle')}
          onPress={() => undefined}
        />
        <ModeCard
          tone="mint"
          icon={<PelaIcon name="Writing" size={48} />}
          title={t('practiceHub.writing.title')}
          subtitle={t('practiceHub.writing.subtitle')}
          onPress={() => undefined}
        />
      </Section>

      <Section title="Tag">
        <Row>
          {TAG_TONES.map((tone) => (
            <Tag
              key={tone}
              tone={tone}
              label={t('uiKit.tagTopic')}
              selected={tags[tone]}
              onPress={() => setTags((s) => ({ ...s, [tone]: !s[tone] }))}
              renderIcon={(sel) => <PelaIcon name="Lesson" size={16} state={sel ? 'default' : 'inactive'} />}
            />
          ))}
        </Row>
      </Section>

      <Section title="Chip">
        {(['soft', 'solid'] as const).map((appearance) =>
          (['sm', 'md'] as const).map((size) => (
            <React.Fragment key={appearance + size}>
              <Caption>{`${appearance} · ${size}`}</Caption>
              <Row>
                {CHIP_TONES.map((tone) => (
                  <Chip key={tone} tone={tone} appearance={appearance} size={size} label={t('uiKit.chipLabel')} />
                ))}
              </Row>
            </React.Fragment>
          )),
        )}
      </Section>

      <Section title="Badge">
        <Row>
          {BADGE_TONES.map((tone) => (
            <Badge key={tone} tone={tone} count={tone === 'soft' ? 120 : 3} />
          ))}
          <Badge tone="coral" />
          <Badge tone="mint" />
        </Row>
      </Section>

      <Section title="Avatar">
        {AVATAR_SIZES.map((size) => (
          <Row key={size}>
            {AVATAR_TONES.map((tone) => (
              <Avatar key={tone} name={t('uiKit.avatarName')} tone={tone} size={size} ring={tone === 'blue'} />
            ))}
          </Row>
        ))}
      </Section>

      <Section title="IconCircle">
        <Row>
          {CIRCLE_SIZES.map((size) => (
            <IconCircle key={size} size={size} renderIcon={(_c, s) => <PelaIcon name="Star" size={s} />} />
          ))}
        </Row>
        <Row>
          {CIRCLE_TONES.map((tone) => (
            <IconCircle key={tone} tone={tone} renderIcon={(c, s) => <UIIcon name="Volume" size={s} color={c} />} />
          ))}
        </Row>
      </Section>

      <Section title="Card">
        {CARD_TONES.map((tone) => (
          <Card key={tone} tone={tone} title={`${t('uiKit.cardTitle')} · ${tone}`} body={t('uiKit.cardBody')} onPress={() => {}} />
        ))}
        <Card title={t('uiKit.cardTitle')} body={t('uiKit.cardBody')} elevated={false} />
        <Card title={t('uiKit.cardTitle')} body={t('uiKit.cardBody')} onPress={() => {}} disabled />
      </Section>

      <Section title="ProgressBar">
        {PROGRESS_TONES.map((tone, i) => (
          <ProgressBar key={tone} tone={tone} progress={i * 0.25} label={i === 2 ? '3/5' : undefined} />
        ))}
      </Section>

      <Section title="StatPill">
        <Row>
          <StatPill kind="streak" value={12} />
          <StatPill kind="star" value={1250} />
          <StatPill kind="streak" value={12} label={t('uiKit.statDays')} />
        </Row>
      </Section>

      <Section title="StarRating">
        <StarRating value={0} />
        <StarRating value={3} />
        <StarRating value={6} max={6} size={20} />
      </Section>

      <Section title="Tabs">
        <Tabs items={tabItems.slice(0, 2)} value={tab2} onChange={(k) => setTab2(k as 'vocab' | 'grammar')} />
        <Tabs items={tabItems} value={tab3} onChange={setTab3} />
      </Section>

      <Section title="AnswerOption">
        {['A', 'B', 'C'].map((k) => (
          <AnswerOption
            key={k}
            keyLabel={k}
            label={t('uiKit.answerSample')}
            state={answer === k ? 'selected' : 'idle'}
            onPress={() => setAnswer(k)}
          />
        ))}
        <Caption>states</Caption>
        {ANSWER_STATES.map((s) => (
          <AnswerOption key={s} keyLabel="A" label={`${t('uiKit.answerSample')} · ${s}`} state={s} />
        ))}
      </Section>

      <Section title="PlayButton · SpeedToggle">
        <Caption>96 idle · 84 playing · 56 disabled</Caption>
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <PlayButton size={96} />
          <PlayButton size={84} state="playing" />
          <PlayButton size={56} state="disabled" />
          <PlayButton size={56} glyph="play" />
        </View>
        <SpeedToggle value={rate} onChange={setRate} />
        <SpeedToggle value={1} onChange={() => undefined} disabled />
      </Section>

      <Section title="TranscriptToggle">
        <Caption>đóng · mở</Caption>
        <TranscriptToggle label="Xem chi tiết đoạn hội thoại" open={false} onPress={() => undefined} />
        <TranscriptToggle label="Ẩn đoạn hội thoại" open onPress={() => undefined} />
      </Section>

      <Section title="InlineBlank · WordChip">
        <Caption>empty · filled · correct · wrong</Caption>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <InlineBlank />
          <InlineBlank state="filled" value="flight" />
          <InlineBlank state="correct" value="flight" />
          <InlineBlank state="wrong" value="ticket" />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {['flight', 'ticket', 'luggage'].map((w) => (
            <WordChip key={w} label={w} selected={chip === w} onPress={() => setChip(w)} />
          ))}
          <WordChip label="gate" disabled />
        </View>
      </Section>

      <Section title="AssistantPromptCard">
        <Caption>idle (có liên kết phụ) · generating · error · offline · không mascot</Caption>
        <AssistantPromptCard
          pose="guide"
          message={t('writing.assistant.idle', { topic: 'Travel' })}
          speaker={t('writing.assistant.speaker')}
          actionLabel={t('writing.assistant.create')}
          onAction={() => undefined}
          secondaryLabel={t('writing.hub.freeform')}
          onSecondary={() => undefined}
        />
        <AssistantPromptCard
          pose="analyze"
          message={t('writing.assistant.generating')}
          actionLabel={t('writing.assistant.create')}
          onAction={() => undefined}
          loading
        />
        <AssistantPromptCard pose="comfort" message={t('writing.assistant.error')} actionLabel={t('writing.assistant.retry')} onAction={() => undefined} />
        <AssistantPromptCard
          pose="comfort"
          message={t('writing.assistant.offline')}
          actionLabel={t('writing.assistant.create')}
          onAction={() => undefined}
          disabled
        />
        <AssistantPromptCard
          pose="comfort"
          showMascot={false}
          speaker={t('writing.assistant.speaker')}
          message={t('writing.assistant.offline')}
          actionLabel={t('writing.assistant.create')}
          onAction={() => undefined}
          disabled
        />
      </Section>

      <Section title="SettingsGroup / SettingsRow">
        <SettingsGroup title="Hồ sơ">
          <SettingsRow label="Chỉnh sửa hồ sơ" icon={<PelaIcon name="Profile" />} onPress={() => undefined} />
          <SettingsRow label="Đổi cấp bậc" icon={<PelaIcon name="Leaderboard" />} value="Thợ học nghề" onPress={() => undefined} />
          <SettingsRow label="Danh sách chặn" icon={<PelaIcon name="Block" />} value="2" onPress={() => undefined} />
        </SettingsGroup>
        <SettingsGroup>
          <SettingsRow label="Xóa tài khoản" icon={<UIIcon name="Trash" size={24} color={theme.colors.warnAccent} />} danger onPress={() => undefined} />
        </SettingsGroup>
      </Section>

      <TimeAndSwitchSection />
      <RatingInputSection />
      <StreakSection />
      <AnswerSheetSection />

      <Section title="BottomNav">
        <View style={{ marginHorizontal: -theme.spacing.screenGutter }}>
          <BottomNav active={nav} onChange={setNav} rankBadgeCount={2} />
        </View>
      </Section>
    </Screen>
  );
}

function TimeAndSwitchSection() {
  const [on, setOn] = React.useState(true);
  const [open, setOpen] = React.useState(false);
  const [time, setTime] = React.useState('20:00');
  return (
    <Section title="SettingsSwitchRow / TimePickerSheet">
      <SettingsGroup title="Học tập">
        <SettingsSwitchRow label="Nhắc học hằng ngày" value={on} onChange={setOn} />
        <SettingsRow label="Giờ nhắc" value={time} onPress={() => setOpen(true)} />
        <SettingsSwitchRow label="Đang tắt" value={false} onChange={() => undefined} disabled />
      </SettingsGroup>
      <TimePickerSheet
        visible={open}
        title="Giờ nhắc học"
        value={time}
        hourLabel="Giờ"
        minuteLabel="Phút"
        confirmLabel="Lưu"
        cancelLabel="Hủy"
        onClose={() => setOpen(false)}
        onConfirm={(v) => {
          setTime(v);
          setOpen(false);
        }}
      />
    </Section>
  );
}

function RatingInputSection() {
  const [stars, setStars] = React.useState(3);
  return (
    <Section title="StarRatingInput">
      <StarRatingInput value={stars} onChange={setStars} starLabel={(n, max) => `${n}/${max}`} />
    </Section>
  );
}

function StreakSection() {
  const theme = useTheme();
  return (
    <Section title="StreakWeek / StreakRestoreCard / TonePill">
      <StreakWeek
        title="Tuần này"
        days={[
          { label: 'T2', state: 'done' },
          { label: 'T3', state: 'done' },
          { label: 'T4', state: 'restored' },
          { label: 'T5', state: 'missed' },
          { label: 'T6', state: 'pending' },
          { label: 'T7', state: 'future' },
          { label: 'CN', state: 'future' },
        ]}
      />
      <Row>
        <TonePill
          label="Kỷ lục: 14 ngày"
          backgroundColor={theme.tones.streak.bg}
          color={theme.tones.streak.fg}
          renderIcon={(c) => <UIIcon name="Trophy" size={16} color={c} />}
        />
        <UIIcon name="Flame" size={24} color={theme.tones.streak.accent} />
        <UIIcon name="Alarm" size={24} color={theme.colors.textBrand} />
        <UIIcon name="StarOutline" size={40} color={theme.colors.borderDefault} />
      </Row>
      <StreakRestoreCard title="Lượt khôi phục tháng này" subtitle="Còn 2/3 lượt · làm mới ngày 01/10" remaining={2} total={3} />
    </Section>
  );
}
