import { useCallback, useEffect, useRef, useState } from 'react';

const noticeLimit = 5;
const defaultNoticeDuration = 2600;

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

export function useNotices() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const nextNoticeId = useRef(0);

  const showNotice = useCallback((input: NoticeInput) => {
    const now = Date.now();
    const notice = {
      ...input,
      id: nextNoticeId.current++,
      expiresAt: input.expiresAt ?? now + defaultNoticeDuration,
    };

    setNotices((current) => {
      const active = current.filter((item) => (
        item.expiresAt > now && !(item.undo?.kind === 'completion' && item.undo.taskId === notice.undo?.taskId)
      ));
      return [...active, notice].slice(-noticeLimit);
    });
  }, []);

  const dismissNotices = useCallback((matches: (notice: Notice) => boolean) => {
    setNotices((current) => {
      const remaining = current.filter((notice) => !matches(notice));
      return remaining.length === current.length ? current : remaining;
    });
  }, []);

  useEffect(() => {
    if (notices.length === 0) return;

    const earliestDeadline = Math.min(...notices.map((notice) => notice.expiresAt));
    const timeout = window.setTimeout(() => {
      const now = Date.now();
      setNotices((current) => current.filter((notice) => notice.expiresAt > now));
    }, Math.max(0, earliestDeadline - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [notices]);

  return { notices, showNotice, dismissNotices };
}
