import { useEffect, useId, useRef, useState } from 'react';

interface TaskActionsProps {
  title: string;
  onEdit: (opener: HTMLButtonElement) => void;
  onDelete: () => void;
}

export function TaskActions({ title, onEdit, onDelete }: TaskActionsProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const actionsRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    function dismissOnOutsidePress(event: PointerEvent) {
      if (event.target instanceof Node && !actionsRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener('pointerdown', dismissOnOutsidePress, true);
    return () => document.removeEventListener('pointerdown', dismissOnOutsidePress, true);
  }, [open]);

  function closeAndFocusTrigger() {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  return (
    <div
      className="task-actions"
      ref={actionsRef}
      onBlur={(event) => {
        const nextFocus = event.relatedTarget;
        if (nextFocus && !event.currentTarget.contains(nextFocus)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (!open || event.key !== 'Escape') return;

        event.preventDefault();
        event.stopPropagation();
        closeAndFocusTrigger();
      }}
    >
      <button
        className="task-more"
        type="button"
        ref={triggerRef}
        aria-label={`更多操作「${title}」`}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setOpen((current) => !current);
        }}
      />
      {open && (
        <div className="task-action-menu" id={menuId}>
          <button
            className="action-button"
            type="button"
            aria-label={`编辑「${title}」`}
            onClick={() => {
              const opener = triggerRef.current;
              setOpen(false);
              if (opener) onEdit(opener);
            }}
          >编辑</button>
          <button
            className="action-button delete-button"
            type="button"
            aria-label={`删除「${title}」`}
            onClick={() => {
              closeAndFocusTrigger();
              onDelete();
            }}
          >删除</button>
        </div>
      )}
    </div>
  );
}
