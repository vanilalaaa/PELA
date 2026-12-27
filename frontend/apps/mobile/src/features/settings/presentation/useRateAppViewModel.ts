import { useCallback, useState } from 'react';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useUseCases } from '../../../app/UseCasesContext';
import { APP_VERSION } from '../../../app/appInfo';

type Phase = 'idle' | 'sending' | 'sent' | 'failed';

/** ViewModel 49 Đánh giá app (UC-28): gửi cần mạng; lỗi hoặc offline thì giữ số sao và góp ý để gửi lại. */
export function useRateAppViewModel() {
  const { settings } = useUseCases();
  const online = useOnlineStatus();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');

  const valid = settings.isValidRating({ stars, comment });
  const submit = useCallback(() => {
    if (!valid || phase === 'sending') return;
    setPhase('sending');
    const text = comment.trim();
    settings.rateApp({ stars, comment: text.length > 0 ? text : null, appVersion: APP_VERSION }).then(
      () => setPhase('sent'),
      () => setPhase('failed'),
    );
  }, [settings, stars, comment, valid, phase]);

  return { stars, setStars, comment, setComment, phase, canSubmit: valid && phase !== 'sending', offline: !online, submit };
}
