import { CommonActions, StackActions, StackRouter, type CommonNavigationAction, type StackActionType } from '@react-navigation/routers';
import { describe, expect, it } from 'vitest';
import { toChangeLevel, toMainTab, toPracticeDetour } from './crossTab';

const router = StackRouter({});
const options = {
  routeNames: ['Main', 'FinalTestResult', 'PracticeDetour', 'ChangeLevel', 'LevelUpTest'],
  routeParamList: {},
  routeGetIdList: {},
};
type State = ReturnType<typeof router.getRehydratedState>;

const onFinalTestResult = (): State =>
  router.getRehydratedState({ stale: true, index: 1, routes: [{ name: 'Main' }, { name: 'FinalTestResult' }] }, options);
const run = (state: State, action: CommonNavigationAction | StackActionType): State =>
  router.getRehydratedState(router.getStateForAction(state, action, options)!, options);
const names = (state: State) => state.routes.map((r) => r.name);

describe('điều hướng chéo tab từ màn ở stack gốc', () => {
  it.each(['ListeningTopics', 'WritingHub'] as const)('26c → %s → Back về lại Kết quả Final Test', (screen) => {
    const opened = run(onFinalTestResult(), CommonActions.navigate(...toPracticeDetour(screen)));
    expect(names(opened)).toEqual(['Main', 'FinalTestResult', 'PracticeDetour']);
    expect(opened.routes[2]?.params).toEqual({ screen });

    expect(names(run(opened, CommonActions.goBack()))).toEqual(['Main', 'FinalTestResult']);
  });

  it('về Lộ trình thì quay về Main đang có, không chồng thêm Main', () => {
    const params = { screen: 'Roadmap', params: { topicId: 't1' } } as const;
    const state = run(onFinalTestResult(), StackActions.popTo(...toMainTab(params)));
    expect(names(state)).toEqual(['Main']);
    expect(state.routes[0]?.params).toEqual(params);
  });

  it('navigate thường sẽ chồng thêm Main (lý do dùng popTo)', () => {
    expect(names(run(onFinalTestResult(), CommonActions.navigate(...toMainTab({ screen: 'Roadmap' }))))).toEqual([
      'Main',
      'FinalTestResult',
      'Main',
    ]);
  });
});

describe('từ màn thi lên cấp về Đổi cấp', () => {
  const onLevelUpTest = (): State =>
    router.getRehydratedState({ stale: true, index: 2, routes: [{ name: 'Main' }, { name: 'ChangeLevel' }, { name: 'LevelUpTest' }] }, options);

  it('quay về Đổi cấp đang có, Back từ đó về Main', () => {
    const state = run(onLevelUpTest(), StackActions.popTo(...toChangeLevel()));
    expect(names(state)).toEqual(['Main', 'ChangeLevel']);
    expect(names(run(state, CommonActions.goBack()))).toEqual(['Main']);
  });

  it('navigate thường sẽ chồng thêm Đổi cấp', () => {
    expect(names(run(onLevelUpTest(), CommonActions.navigate(...toChangeLevel())))).toEqual(['Main', 'ChangeLevel', 'LevelUpTest', 'ChangeLevel']);
  });
});
