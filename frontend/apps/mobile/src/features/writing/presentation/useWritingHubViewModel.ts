import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useUseCases } from '../../../app/UseCasesContext';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useSession } from '../../../app/session/sessionStore';
import { assistantView, choiceFromBankPrompt, discardWarnsQuotaHeld, failureForTopic, nextQuota, toWritingError, visibleWritingTopics, type GenerateFailure } from '../application';
import type {
  GradingQuota,
  WritingBankPrompt,
  WritingDraft,
  WritingError,
  WritingPromptChoice,
  WritingPromptList,
  WritingTopic,
} from '../application';

/** Hộp xác nhận xóa nháp ở hàng "Bài nháp" (GAP-141): một nháp, hoặc tất cả (ghi số nháp). */
export type DraftDiscardAsk = { kind: 'one'; draftId: string } | { kind: 'all'; count: number };
export type DraftDiscardToast = { kind: 'discarded' | 'discardedAll' | 'discardFailed'; count: number; nonce: number };

export type HubLoad<T> = { kind: 'loading' } | { kind: 'ready'; data: T } | { kind: 'error'; error: WritingError };

const failed = (e: unknown, online: boolean): WritingError => (online ? toWritingError(e) : { kind: 'offline' });

/**
 * ViewModel tab "Đề bài" của 39 Writing Hub (UC-10, UC-23, UC-24): chủ đề ở cấp hiện tại, đề gợi ý, lượt chấm còn lại
 * (API-54, có thể thiếu), nháp trên máy. Bài đã nộp ở tab riêng (useWritingSubmittedViewModel). Đề AI luôn trả về một
 * đề (BR-7); màn chỉ điều hướng.
 * Tải lại lỗi mà đã có dữ liệu thì giữ dữ liệu cũ và bật `stale` (dòng báo có nút Thử lại), không xóa trắng màn.
 */
export function useWritingHubViewModel() {
  const { writing, writingDrafts } = useUseCases();
  const online = useOnlineStatus();
  const userId = useSession((s) => s.me?.userId ?? null);

  const [topics, setTopics] = useState<HubLoad<WritingTopic[]>>({ kind: 'loading' });
  const [topic, setTopic] = useState<string | null>(null);
  const [prompts, setPrompts] = useState<HubLoad<WritingPromptList>>({ kind: 'loading' });
  const [quota, setQuota] = useState<GradingQuota | null>(null);
  const [drafts, setDrafts] = useState<WritingDraft[]>([]);
  const [stale, setStale] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generateFailed, setGenerateFailed] = useState<false | GenerateFailure>(false);
  const [discardAsk, setDiscardAsk] = useState<DraftDiscardAsk | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [discardToast, setDiscardToast] = useState<DraftDiscardToast | null>(null);
  // Chỉ nhận kết quả của topic đang chọn (người dùng đổi topic khi lần tải trước chưa xong).
  const topicRef = useRef<string | null>(null);
  // Dữ liệu đã tải thành công gần nhất, dùng lại khi tải lại lỗi.
  const lastTopics = useRef<WritingTopic[] | null>(null);
  const lastPrompts = useRef(new Map<string, WritingPromptList>());

  const loadPrompts = useCallback(
    async (name: string) => {
      topicRef.current = name;
      const cached = lastPrompts.current.get(name);
      setPrompts(cached ? { kind: 'ready', data: cached } : { kind: 'loading' });
      try {
        const data = await writing.listPrompts(name);
        lastPrompts.current.set(name, data);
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
      const data = visibleWritingTopics(await writing.listTopics());
      lastTopics.current = data;
      setTopics({ kind: 'ready', data });
      const keep = data.find((x) => x.name === topicRef.current)?.name ?? data[0]?.name ?? null;
      setTopic(keep);
      if (keep) void loadPrompts(keep);
      else setPrompts({ kind: 'ready', data: { items: [] } });
    } catch (e) {
      if (lastTopics.current) setStale(true);
      else setTopics({ kind: 'error', error: failed(e, online) });
    }
  }, [writing, online, loadPrompts]);

  const loadDrafts = useCallback(async () => {
    if (!userId) return;
    setDrafts(await writingDrafts.listDrafts(userId).catch(() => []));
  }, [writingDrafts, userId]);

  // Lượt chấm tải riêng, không chặn danh sách đề; lỗi thì giữ số cũ (lần đầu lỗi: chip ẩn).
  const loadQuota = useCallback(async () => {
    const snapshot = await writing.readQuota();
    setQuota((q) => nextQuota(q, snapshot));
  }, [writing]);

  const reload = useCallback(() => {
    setStale(false);
    void loadDrafts();
    void loadQuota();
    void loadTopics();
  }, [loadDrafts, loadQuota, loadTopics]);

  // Quay lại từ Soạn bài/Kết quả: nháp và lượt chấm có thể đã đổi. `reload` đổi theo `online`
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
    /** Tải lại nháp (tab Bài đã nộp vừa tạo lại nháp từ bài chấm hỏng, GAP-10). */
    reloadDrafts: loadDrafts,
    /** Xóa nháp ngay ở hàng "Bài nháp" (GAP-141): nút trên từng thẻ, và "Xóa tất cả nháp (n)". */
    discarding,
    discardAsk,
    /** Trong số nháp sắp xóa có nháp đang chờ lượt chấm: hộp xác nhận báo bài sẽ không được chấm nữa. */
    discardWarnsHeld:
      discardAsk !== null &&
      discardWarnsQuotaHeld(discardAsk.kind === 'one' ? drafts.filter((d) => d.draftId === discardAsk.draftId) : drafts),
    askDiscard: (draftId: string) => setDiscardAsk({ kind: 'one', draftId }),
    askDiscardAll: () => (drafts.length > 0 ? setDiscardAsk({ kind: 'all', count: drafts.length }) : undefined),
    cancelDiscard: () => setDiscardAsk(null),
    /** Xác nhận: mỗi nháp một `writing_draft_delete` trong outbox (offline cũng được), rồi tải lại danh sách. */
    confirmDiscard: async () => {
      const ask = discardAsk;
      setDiscardAsk(null);
      if (!ask || !userId || discarding) return;
      const ids = ask.kind === 'one' ? [ask.draftId] : drafts.map((d) => d.draftId);
      setDiscarding(true);
      const show = (kind: DraftDiscardToast['kind'], count: number) => setDiscardToast((t) => ({ kind, count, nonce: (t?.nonce ?? 0) + 1 }));
      try {
        const count = await writingDrafts.discardDrafts(userId, ids);
        show(ask.kind === 'one' ? 'discarded' : 'discardedAll', count);
      } catch {
        show('discardFailed', 0);
      } finally {
        setDiscarding(false);
        await loadDrafts();
      }
    },
    discardToast,
    clearDiscardToast: () => setDiscardToast(null),
    generating,
    generateFailed,
    /** Thẻ Trợ lý tạo đề: 4 trạng thái; Hub đang hiện lỗi có mascot thì thẻ ẩn Thỏ. */
    assistant: assistantView({
      online,
      generating,
      failed: generateFailed,
      hasTopic: !!topic,
      otherMascot: prompts.kind === 'error' || (topics.kind === 'error' && topics.error.kind !== 'levelRequired'),
    }),
    /** Đề AI (RAG) hoặc đề có sẵn kèm fallbackReason; null khi không gọi được server. */
    generate: async (): Promise<WritingPromptChoice | null> => {
      if (!topic || generating) return null;
      setGenerating(true);
      setGenerateFailed(false);
      try {
        return await writing.generatePrompt({ topic });
      } catch (e) {
        // Người học đổi chủ đề trong lúc chờ thì bỏ lỗi, như loadPrompts.
        const failure = failureForTopic(topic, topicRef.current, e);
        if (failure) setGenerateFailed(failure);
        return null;
      } finally {
        setGenerating(false);
      }
    },
    choose: (p: WritingBankPrompt) => choiceFromBankPrompt(p),
  };
}
