import { useEffect, useId, useRef, useState } from 'react';
import { taskPriorityLabels } from './taskPriority';
import type { TaskPriority } from './taskPriority';

const priorityChoices = ['high', 'medium', 'low', 'none'] as const satisfies readonly TaskPriority[];

interface TaskFormOptionsProps {
  priority: TaskPriority;
  onAddDescription?: () => void;
  onSelectPriority: (priority: TaskPriority) => void;
}

export function TaskFormOptions({ priority, onAddDescription, onSelectPriority }: TaskFormOptionsProps) {
  const [menu, setMenu] = useState<'options' | 'priority' | null>(null);
  const optionsId = useId();
  const prioritiesId = `${optionsId}-priorities`;
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const priorityTrigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menu) return;

    function dismissOnOutsidePress(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setMenu(null);
    }

    document.addEventListener('pointerdown', dismissOnOutsidePress, true);
    return () => document.removeEventListener('pointerdown', dismissOnOutsidePress, true);
  }, [menu]);

  function closeAndFocusTrigger() {
    setMenu(null);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <div
      className="task-form-options"
      ref={container}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMenu(null);
      }}
      onKeyDown={(event) => {
        if (!menu || event.key !== 'Escape' || event.nativeEvent.isComposing) return;

        event.preventDefault();
        event.stopPropagation();
        if (menu === 'priority') {
          setMenu('options');
          priorityTrigger.current?.focus({ preventScroll: true });
        } else {
          closeAndFocusTrigger();
        }
      }}
    >
      <button
        className="button icon-button task-form-utility"
        type="button"
        ref={trigger}
        aria-label="更多选项"
        title="更多选项"
        aria-expanded={menu !== null}
        aria-controls={menu ? optionsId : undefined}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setMenu((current) => current ? null : 'options');
        }}
      >
        <span className="plus-icon" aria-hidden="true" />
      </button>
      {priority !== 'none' && (
        <div className="task-form-priority-tag" data-priority={priority}>
          <span>{taskPriorityLabels[priority]}<span className="sr-only">优先级</span></span>
          <button
            className="button icon-button task-form-clear-priority"
            type="button"
            aria-label="取消优先级"
            title="取消优先级"
            onClick={() => {
              onSelectPriority('none');
              closeAndFocusTrigger();
            }}
          >
            <span className="plus-icon close-icon" aria-hidden="true" />
          </button>
        </div>
      )}
      {menu && (
        <div className="task-form-menu" id={optionsId}>
          {onAddDescription && (
            <button
              className="action-button task-form-menu-item"
              type="button"
              onClick={() => {
                setMenu(null);
                onAddDescription();
              }}
            >
              <span className="task-form-menu-label">
                <svg className="task-form-menu-icon" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M2.5 3.5h11 M2.5 6.5h11 M2.5 9.5h11 M2.5 12.5h6" />
                </svg>
                描述
              </span>
            </button>
          )}
          <div className="task-form-priority">
            <button
              className="action-button task-form-menu-item"
              type="button"
              ref={priorityTrigger}
              aria-expanded={menu === 'priority'}
              aria-controls={menu === 'priority' ? prioritiesId : undefined}
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                setMenu((current) => current === 'priority' ? 'options' : 'priority');
              }}
            >
              <span className="task-form-menu-label">
                <svg className="task-form-menu-icon" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M2.5 14.5v-12c4-2.5 7 2.5 11 0v7c-4 2.5-7-2.5-11 0" />
                </svg>
                优先级
              </span>
              <span aria-hidden="true">›</span>
            </button>
            {menu === 'priority' && (
              <div className="task-form-menu task-form-priority-menu" id={prioritiesId} role="group" aria-label="优先级">
                {priorityChoices.map((choice) => (
                  <button
                    key={choice}
                    className="action-button task-form-menu-item"
                    type="button"
                    aria-current={choice === priority || undefined}
                    onClick={() => {
                      onSelectPriority(choice);
                      closeAndFocusTrigger();
                    }}
                  >
                    {taskPriorityLabels[choice]}
                    {choice === priority && <span aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
