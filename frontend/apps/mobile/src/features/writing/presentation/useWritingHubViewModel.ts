import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useUseCases } from '../../../app/UseCasesContext';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useSession } from '../../../app/session/sessionStore';
import { assistantView, choiceFromBankPrompt, nextQuota, settleSubmittedDrafts, toWritingError } from '../application';
import type {
  GradingQuota,
  WritingBankPrompt,
  WritingDraft,
  WritingError,
  WritingHistoryPage,
  WritingPromptChoice,
  WritingPromptList,
  WritingTopic,
} from '../application';

const RECENT_LIMIT = 3;
/** Lịch sử có cả bài nháp do hết lượt (status draft): xin thêm để còn đủ 3 bài đã nộp sau khi lọc. */
const RECENT_FETCH = 10;

export type HubLoad<T> = { kind: 'loading' } | { kind: 'ready'; data: T } | { kind: 'error'; error: WritingError };

type RecentItems = WritingHistoryPage['items'];

const failed = (e: unknown, online: boolean): WritingError => (online ? toWritingError(e) : { kind: 'offline' });

/**
 * ViewModel 39 Writing Hub (UC-10, UC-23, UC-24): chủ đề ở cấp hiện tại, đề gợi ý, lượt chấm còn lại (API-54, có thể
 * thiếu), nháp trên máy, ba bài gần nhất. Đề AI luôn trả về một đề (BR-7); màn chỉ điều hướng.
 * Tải lại lỗi mà đã có dữ liệu thì giữ dữ liệu cũ và bật `stale` (dòng báo có nút Thử lại), không xóa trắng màn.
 */
export function useWritingHubViewModel() {
  const { writing, writingDrafts } = useUseCases();
  const online = useOnlineStatus();
  const userId = useSession((s) => s.me?.userId ?? null);

  const [topics, setTopics] = useState<HubLoad<WritingTopic[]>>({ kind: 'loading' });
  const [topic, setTopic] = useState<string | null>(null);
  const [prompts, setPrompts] = useState<HubLoad<WritingPromptList>>({ kind: 'loading' });
  const [recent, setRecent] = useState<HubLoad<RecentItems>>({ kind: 'loading' });
  const [quota, setQuota] = useState<GradingQuota | null>(null);
  const [drafts, setDrafts] = useState<WritingDraft[]>([]);
  const [stale, setStale] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generateFailed, setGenerateFailed] = useState(false);
  // Chỉ nhận kết quả của topic đang chọn (người dùng đổi topic khi lần tải trước chưa xong).
  const topicRef = useRef<string | null>(null);
  // Dữ liệu đã tải thành công gần nhất, dùng lại khi tải lại lỗi.
  const lastTopics = useRef<WritingTopic[] | null>(null);
  const lastPrompts = useRef(new Map<string, WritingPromptList>());
  const lastRecent = useRef<RecentItems | null>(null);

  const loadPrompts = useCallback(
    async (name: string) => {
      topicRef.current = name;
      const cached = lastPrompts.current.get(name);
      setPrompts(cached ? { kind: 'ready', data: cached } : { kind: 'loading' });
      try {
        const data = await writing.listPrompts(name);
        lastPrompts.current.set(name, data);
        setQuota((q) => nextQuota(q, data));
        if (topicRef.current === name) setPrompts({ kind: 'ready', data });
      } catch (e) {
        if (topicRef.current !== name) return;
        if (cached) setStale(true);
        else setPrompts({ kind: 'error', error: failed(e, online) });
      }
    },
    [writing, online],
  );

  const loadTopics = useCallback(async () => {
    try {
      const data = await writing.listTopics();
      lastTopics.current = data;
      setTopics({ kind: 'ready', data });
      const keep = data.find((x) => x.name === topicRef.current)?.name ?? data[0]?.name ?? null;
      setTopic(keep);
      if (keep) void loadPrompts(keep);
      else setPrompts({ kind: 'ready', data: { items: [], gradingsLeft: null, dailyLimit: null } });
    } catch (e) {
      if (lastTopics.current) setStale(true);
      else setTopics({ kind: 'error', error: failed(e, online) });
    }
  }, [writing, online, loadPrompts]);

  const loadDrafts = useCallback(async () => {
    if (!userId) return;
    setDrafts(await writingDrafts.listDrafts(userId).catch(() => []));
  }, [writingDrafts, userId]);

  const loadRecent = useCallback(async () => {
    try {
      const page = await writing.getHistory({ limit: RECENT_FETCH });
      // Bài đã nộp vừa chấm hỏng (người học đã rời màn Đang chấm): tạo lại nháp (GAP-10).
      if (userId && (await settleSubmittedDrafts(writingDrafts, userId, page.items)) > 0) void loadDrafts();
      // Nháp trên server (API-4) chưa dùng: nháp chỉ ở máy.
      const data = page.items.filter((x) => x.status !== 'draft').slice(0, RECENT_LIMIT);
      lastRecent.current = data;
      setRecent({ kind: 'ready', data });
    } catch (e) {
      if (lastRecent.current) setStale(true);
      else setRecent({ kind: 'error', error: failed(e, online) });
    }
  }, [writing, writingDrafts, userId, loadDrafts, online]);

  const reload = useCallback(() => {
    setStale(false);
    void loadDrafts();
    void loadTopics();
    void loadRecent();
  }, [loadDrafts, loadTopics, loadRecent]);

  // Quay lại từ Soạn bài/Kết quả: nháp, lượt chấm và lịch sử có thể đã đổi. `reload` đổi theo `online`
  // nên có mạng lại thì tự tải lại.
  useFocusEffect(reload);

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
    /** Đang hiện dữ liệu cũ vì lần tải lại gần nhất bị lỗi. */
    stale,
    /** Lượt chấm còn lại hôm nay; null khi server chưa trả (API-54) thì chỉ biết khi nộp bị 429. */
    quota,
    drafts,
    recent,
    generating,
    generateFailed,
    /** Thẻ Trợ lý tạo đề: 4 trạng thái; Hub đang hiện lỗi có mascot thì thẻ ẩn Thỏ. */
    assistant: assistantView({ online, generating, failed: generateFailed, hasTopic: !!topic, otherMascot: prompts.kind === 'error' }),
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
