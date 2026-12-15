import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../../core/ui/theme';
import { BottomSheet, Button, Chip, ConfirmDialog, Screen } from '../../core/ui/components';
import { UIIcon } from '../../core/ui/icons';
import { useQuery } from '@tanstack/react-query';
import { clearLearningSnapshotsForDev, devMock, resolvedDataSources } from '../container';
import type { DevMockTools } from '../mockWiringTypes';
import { resetSnapshotResources } from '../hooks/useSnapshotResource';
import { useSession } from '../session/sessionStore';
import { useUseCases } from '../UseCasesContext';

/**
 * Màn "Storybook" nội bộ, chỉ có trong bản dev. Mục lục các trang con theo đợt (đợt 1: hành động
 * và nhập liệu, đợt 2: hiển thị); các component chưa làm lại theo Figma vẫn hiển thị ở đây.
 * Trạng thái "pressed" chỉ thấy khi đang chạm.
 *
 * Chỉ được đăng ký vào navigator khi `__DEV__` (xem RootNavigator.tsx). Công cụ mock lấy qua `devMock`
 * (app/mockWiring), null ở bản production.
 */
export function UiKitScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [sheetVisible, setSheetVisible] = useState(false);
  const [dialog, setDialog] = useState<'none' | 'default' | 'destructive'>('none');
  const navigation = useNavigation();

  return (
    <Screen edges={['bottom']} contentStyle={{ gap: theme.spacing.lg }}>
      <View>
        <Text style={{ color: theme.colors.textPrimary, ...theme.typeScale.h2 }}>
          {t('uiKit.title')}
        </Text>
        <Text style={{ color: theme.colors.textSecondary, marginTop: theme.spacing.xs }}>{t('uiKit.subtitle')}</Text>
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <Button label={t('uiKit.openActions')} variant="soft" fullWidth onPress={() => navigation.navigate('DevUiKitActions')} />
        <Button label={t('uiKit.openDisplay')} variant="soft" fullWidth onPress={() => navigation.navigate('DevUiKitDisplay')} />
        <Button label={t('uiKit.openAuth')} variant="soft" fullWidth onPress={() => navigation.navigate('DevUiKitAuth')} />
        {/* Mock: về surveyPending + xoá nháp khảo sát, giữ phiên rồi chuyển sang nhánh Onboarding. */}
        {devMock ? (
          <Button
            label={t('uiKit.resetOnboarding')}
            variant="secondary"
            fullWidth
            onPress={async () => {
              await devMock?.resetOnboarding();
              const me = useSession.getState().me;
              if (!me) return;
              useSession.getState().signIn(me, { screen: 'Survey' });
              // Nhánh Onboarding có thể đã mount (đang ở Placement): đặt lại stack về câu 1 sau khi nhánh đổi.
              requestAnimationFrame(() => navigation.reset({ index: 0, routes: [{ name: 'Onboarding', params: { screen: 'Survey' } }] }));
            }}
            testID="uikit-reset-onboarding"
          />
        ) : null}
      </View>

      {devMock ? <MockSection dev={devMock} /> : null}

      <Section title={t('uiKit.sectionSheet')}>
        <Button label={t('uiKit.openSheet')} onPress={() => setSheetVisible(true)} />
        <BottomSheet visible={sheetVisible} onClose={() => setSheetVisible(false)}>
          <Text style={{ color: theme.colors.textPrimary, ...theme.typeScale.h3 }}>{t('uiKit.sheetTitle')}</Text>
          <Text style={{ color: theme.colors.textSecondary, marginTop: theme.spacing.sm }}>
            {t('uiKit.sheetBody')}
          </Text>
          <Button label={t('common.close')} variant="ghost" onPress={() => setSheetVisible(false)} />
        </BottomSheet>
      </Section>

      <Section title={t('uiKit.sectionDialog')}>
        <Button label={t('uiKit.openDialog')} onPress={() => setDialog('default')} />
        <Button label={t('uiKit.openDialogDestructive')} variant="warn" onPress={() => setDialog('destructive')} />
        <ConfirmDialog
          visible={dialog !== 'none'}
          destructive={dialog === 'destructive'}
          title={t('uiKit.dialogTitle')}
          message={t('uiKit.dialogBody')}
          cancelLabel={t('common.cancel')}
          confirmLabel={t('common.ok')}
          onCancel={() => setDialog('none')}
          onConfirm={() => setDialog('none')}
          renderIcon={(color, size) => <UIIcon name={dialog === 'destructive' ? 'Close' : 'Check'} size={size} color={color} />}
          testID="uikit-dialog"
        />
      </Section>
    </Screen>
  );
}

/** Chế độ mock, biến thể dữ liệu và các nút đặt lại (chỉ khi có `devMock`). */
function MockSection({ dev }: { dev: DevMockTools }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [mockMode, setMockMode] = dev.mockMode.useValue();
  const [learningVariant, setLearningVariant] = dev.learningVariant.useValue();
  const [ftMode, setFtMode] = dev.finalTestOutcome.useValue();
  // Kịch bản của server giả (vd. writing.aiFallback); `empty` đi theo nút chế độ Rỗng ở trên nên không liệt kê.
  const [scenarios, setScenarios] = useState(() => dev.scenarios().filter((s) => s.id !== 'empty'));
  const toggleScenario = (id: string, active: boolean) => {
    dev.setScenario(id, active);
    setScenarios(dev.scenarios().filter((s) => s.id !== 'empty'));
  };
  const sources = resolvedDataSources();
  const { roadmap } = useUseCases();
  // Thử gọi một Mock repository để thấy 3 chế độ: số chủ đề / mảng rỗng / mã lỗi.
  const probe = useQuery({
    queryKey: ['dev', 'mockProbe', mockMode],
    queryFn: () => roadmap.getRoadmap(),
    enabled: false,
    retry: false,
  });
  const probeText = probe.isFetching
    ? t('uiKit.mockProbe.loading')
    : probe.error
      ? t('uiKit.mockProbe.error', { code: (probe.error as { code?: string }).code ?? probe.error.message })
      : probe.data
        ? t('uiKit.mockProbe.result', { count: probe.data.topics.length })
        : '';

  return (
    <Section title={t('uiKit.mockTitle')}>
      <Text style={{ color: theme.colors.textSecondary, ...theme.typeScale.caption }}>{t('uiKit.mockHint')}</Text>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        {dev.mockMode.options.map((m) => (
          <Button
            key={m}
            size="sm"
            label={t(`uiKit.mockMode.${m}`)}
            variant={mockMode === m ? 'primary' : 'secondary'}
            onPress={() => setMockMode(m)}
            testID={`uikit-mock-${m}`}
          />
        ))}
      </View>
      <Button size="sm" variant="soft" label={t('uiKit.mockProbe.run')} onPress={() => void probe.refetch()} />
      {probeText ? (
        <Text testID="mock-probe-result" style={{ color: theme.colors.textPrimary, ...theme.typeScale.bodyStrong }}>
          {probeText}
        </Text>
      ) : null}
      <Text style={{ color: theme.colors.textSecondary, ...theme.typeScale.caption }}>{t('uiKit.learningVariantHint')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
        {dev.learningVariant.options.map((v) => (
          <Button
            key={v}
            size="sm"
            label={t(`uiKit.learningVariant.${v}`)}
            variant={learningVariant === v ? 'primary' : 'secondary'}
            onPress={() => setLearningVariant(v)}
            testID={`uikit-variant-${v}`}
          />
        ))}
      </View>
      <Text style={{ color: theme.colors.textSecondary, ...theme.typeScale.caption }}>{t('uiKit.finalTestHint')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
        {dev.finalTestOutcome.options.map((m) => (
          <Button
            key={m}
            size="sm"
            label={t(`uiKit.finalTestOutcome.${m}`)}
            variant={ftMode === m ? 'primary' : 'secondary'}
            onPress={() => setFtMode(m)}
            testID={`uikit-ft-${m}`}
          />
        ))}
        <Button size="sm" variant="soft" label={t('uiKit.resetFinalTest')} onPress={() => void dev.resetFinalTest()} testID="uikit-ft-reset" />
        <Button size="sm" variant="soft" label={t('uiKit.resetLevel')} onPress={() => void dev.resetLevel()} testID="uikit-level-reset" />
        <Button size="sm" variant="soft" label={t('uiKit.resetAccount')} onPress={() => void dev.resetAccount()} testID="uikit-account-reset" />
        <Button size="sm" variant="soft" label={t('uiKit.toggleGoogle')} onPress={() => void dev.toggleGoogleAccount()} testID="uikit-google-toggle" />
        <Button size="sm" variant="soft" label={t('uiKit.resetSocial')} onPress={() => void dev.resetSocial()} testID="uikit-social-reset" />
      </View>
      <Text style={{ color: theme.colors.textSecondary, ...theme.typeScale.caption }}>{t('uiKit.scenariosHint')}</Text>
      <View style={{ gap: theme.spacing.xs }}>
        {scenarios.map((s) => (
          <Button
            key={s.id}
            size="sm"
            fullWidth
            label={`${s.active ? t('uiKit.scenarioOn') : t('uiKit.scenarioOff')} · ${s.id}`}
            accessibilityLabel={`${s.id}: ${s.description}`}
            variant={s.active ? 'primary' : 'secondary'}
            onPress={() => toggleScenario(s.id, !s.active)}
            testID={`uikit-scenario-${s.id}`}
          />
        ))}
        <Button
          size="sm"
          variant="soft"
          label={t('uiKit.resetFakeServer')}
          onPress={() => void dev.resetFakeServer().then(() => setScenarios(dev.scenarios().filter((s) => s.id !== 'empty')))}
          testID="uikit-reset-fake-server"
        />
      </View>
      <Button
        size="sm"
        variant="soft"
        label={t('uiKit.clearLearningSnapshots')}
        onPress={async () => {
          await clearLearningSnapshotsForDev();
          resetSnapshotResources();
        }}
        testID="uikit-clear-snapshots"
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs }}>
        {Object.entries(sources).map(([feature, source]) => (
          <Chip key={feature} label={`${feature}: ${source}`} tone={source === 'api' ? 'sky' : 'neutral'} />
        ))}
      </View>
    </Section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text style={{ color: theme.colors.textPrimary, ...theme.typeScale.h3 }}>
        {title}
      </Text>
      {children}
    </View>
  );
}
