import { useCallback, useEffect, useRef, useState } from 'react';

const defaultNoticeDuration = 2600;
export const noticeMotionDuration = 240;

export type NoticeUndo =
  | { kind: 'delete'; taskId: string }
  | { kind: 'completion'; taskId: string };

interface NoticeInput {
  message: string;
  error?: boolean;
  undo?: NoticeUndo;
  expiresAt?: number;
}

export interface Notice extends NoticeInput {
  id: number;
  expiresAt: number;
}

interface NoticeDisplay {
  current: Notice | null;
  outgoing: Notice | null;
}

export function useNotices() {
  const [{ current, outgoing }, setDisplay] = useState<NoticeDisplay>({ current: null, outgoing: null });
  const nextNoticeId = useRef(0);

  const showNotice = useCallback((input: NoticeInput) => {
    const now = Date.now();
    const notice = {
      ...input,
      id: nextNoticeId.current++,
      expiresAt: input.expiresAt ?? now + defaultNoticeDuration,
    };

    setDisplay(({ current }) => ({
      current: notice,
      outgoing: current && current.expiresAt > now ? current : null,
    }));
  }, []);

  const dismissNotices = useCallback((matches: (notice: Notice) => boolean) => {
    setDisplay((display) => {
      const { current, outgoing } = display;
      const next = {
        current: current && matches(current) ? null : current,
        outgoing: outgoing && matches(outgoing) ? null : outgoing,
      };
      return next.current === current && next.outgoing === outgoing ? display : next;
    });
  }, []);

  useEffect(() => {
    if (!current) return;

    const timeout = window.setTimeout(
      () => dismissNotices((notice) => notice.id === current.id),
      Math.max(0, current.expiresAt - Date.now()),
    );
    return () => window.clearTimeout(timeout);
  }, [current, dismissNotices]);

  useEffect(() => {
    if (!outgoing) return;

    const timeout = window.setTimeout(
      () => dismissNotices((notice) => notice.id === outgoing.id),
      noticeMotionDuration,
    );
    return () => window.clearTimeout(timeout);
  }, [outgoing, dismissNotices]);

  return { current, outgoing, showNotice, dismissNotices };
}
