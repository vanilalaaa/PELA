import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useUseCases } from '../../../app/UseCasesContext';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useSession } from '../../../app/session/sessionStore';
import { choiceFromBankPrompt, toWritingError } from '../application';
import type {
  WritingBankPrompt,
  WritingDraft,
  WritingError,
  WritingHistoryPage,
  WritingPromptChoice,
  WritingPromptList,
  WritingTopic,
} from '../application';

const RECENT_LIMIT = 3;

export type HubLoad<T> = { kind: 'loading' } | { kind: 'ready'; data: T } | { kind: 'error'; error: WritingError };

const failed = (e: unknown, online: boolean): WritingError => (online ? toWritingError(e) : { kind: 'offline' });

/**
 * ViewModel 39 Writing Hub (UC-10, UC-23, UC-24): chủ đề ở cấp hiện tại, đề gợi ý, lượt chấm còn lại (API-54, có thể
 * thiếu), nháp trên máy, ba bài gần nhất. Đề AI luôn trả về một đề (BR-7); màn chỉ điều hướng.
 */
export function useWritingHubViewModel() {
  const { writing, writingDrafts } = useUseCases();
  const online = useOnlineStatus();
  const userId = useSession((s) => s.me?.userId ?? null);

  const [topics, setTopics] = useState<HubLoad<WritingTopic[]>>({ kind: 'loading' });
  const [topic, setTopic] = useState<string | null>(null);
  const [prompts, setPrompts] = useState<HubLoad<WritingPromptList>>({ kind: 'loading' });
  const [recent, setRecent] = useState<HubLoad<WritingHistoryPage['items']>>({ kind: 'loading' });
  const [drafts, setDrafts] = useState<WritingDraft[]>([]);
  const [generating, setGenerating] = useState(false);
  const [generateFailed, setGenerateFailed] = useState(false);
  // Chỉ nhận kết quả của topic đang chọn (người dùng đổi topic khi lần tải trước chưa xong).
  const topicRef = useRef<string | null>(null);

  const loadPrompts = useCallback(
    async (name: string) => {
      const same = topicRef.current === name;
      topicRef.current = name;
      setPrompts((s) => (same && s.kind === 'ready' ? s : { kind: 'loading' }));
      try {
        const data = await writing.listPrompts(name);
        if (topicRef.current === name) setPrompts({ kind: 'ready', data });
      } catch (e) {
        if (topicRef.current === name) setPrompts({ kind: 'error', error: failed(e, online) });
      }
    },
    [writing, online],
  );

  const loadTopics = useCallback(async () => {
    setTopics((s) => (s.kind === 'ready' ? s : { kind: 'loading' }));
    try {
      const data = await writing.listTopics();
      setTopics({ kind: 'ready', data });
      const keep = data.find((x) => x.name === topicRef.current)?.name ?? data[0]?.name ?? null;
      setTopic(keep);
      if (keep) void loadPrompts(keep);
      else setPrompts({ kind: 'ready', data: { items: [], gradingsLeft: null, dailyLimit: null } });
    } catch (e) {
      setTopics({ kind: 'error', error: failed(e, online) });
    }
  }, [writing, online, loadPrompts]);

  const loadRecent = useCallback(async () => {
    try {
      const page = await writing.getHistory({ limit: RECENT_LIMIT });
      // Nháp trên server (API-4) chưa dùng: nháp chỉ ở máy.
      setRecent({ kind: 'ready', data: page.items.filter((x) => x.status !== 'draft').slice(0, RECENT_LIMIT) });
    } catch (e) {
      setRecent({ kind: 'error', error: failed(e, online) });
    }
  }, [writing, online]);

  const loadDrafts = useCallback(async () => {
    if (!userId) return;
    setDrafts(await writingDrafts.listDrafts(userId).catch(() => []));
  }, [writingDrafts, userId]);

  const reload = useCallback(() => {
    void loadDrafts();
    void loadTopics();
    void loadRecent();
  }, [loadDrafts, loadTopics, loadRecent]);

  // Quay lại từ Soạn bài/Kết quả: nháp, lượt chấm và lịch sử có thể đã đổi. `reload` đổi theo `online`
  // nên có mạng lại thì tự tải lại.
  useFocusEffect(reload);

  const quota = prompts.kind === 'ready' && prompts.data.gradingsLeft != null ? prompts.data : null;

  return {
    online,
    topics,
    topic,
    selectTopic: (name: string) => {
      if (name === topic) return;
      setTopic(name);
      setGenerateFailed(false);
      void loadPrompts(name);
    },
    prompts,
    retryPrompts: () => (topic ? void loadPrompts(topic) : void loadTopics()),
    retry: reload,
    /** Lượt chấm còn lại hôm nay; null khi server chưa trả (API-54) thì chỉ biết khi nộp bị 429. */
    quota: quota ? { left: quota.gradingsLeft ?? 0, limit: quota.dailyLimit } : null,
    drafts,
    recent,
    generating,
    generateFailed,
    canGenerate: online && !!topic && !generating,
    /** Đề AI (RAG) hoặc đề có sẵn kèm fallbackReason; null khi không gọi được server. */
    generate: async (): Promise<WritingPromptChoice | null> => {
      if (!topic || generating) return null;
      setGenerating(true);
      setGenerateFailed(false);
      try {
        return await writing.generatePrompt({ topic });
      } catch {
        setGenerateFailed(true);
        return null;
      } finally {
        setGenerating(false);
      }
    },
    choose: (p: WritingBankPrompt) => choiceFromBankPrompt(p),
  };
}
