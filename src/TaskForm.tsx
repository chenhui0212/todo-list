import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { TaskFormOptions } from './TaskFormOptions';
import type { TaskPriority } from './taskPriority';
import type { Task, TaskInput } from './tasks';

const DescriptionEditor = lazy(() => import('./DescriptionEditor'));

interface TaskFormProps {
  id: string;
  task?: Task;
  onSave: (input: TaskInput) => boolean;
  onCancel: () => void;
}

export function TaskForm({ id, task, onSave, onCancel }: TaskFormProps) {
  const fieldId = useId();
  const titleField = useRef<HTMLInputElement>(null);
  const confirmingComposition = useRef(false);
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'none');
  const [descriptionAdded, setDescriptionAdded] = useState(false);
  const [titleError, setTitleError] = useState(false);
  const hasTitle = title.trim().length > 0;
  const addDisabled = !task && !hasTitle;
  const descriptionVisible = descriptionAdded || Boolean(task?.description);
  const saveLabel = task ? '保存修改' : '添加任务';

  useEffect(() => {
    titleField.current?.focus();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmingComposition.current) {
      confirmingComposition.current = false;
      return;
    }

    if (!hasTitle) {
      setTitleError(true);
      titleField.current?.focus();
      return;
    }

    if (onSave({ title, description, priority }) && !task) {
      setTitle('');
      setDescription('');
      setPriority('none');
      setDescriptionAdded(false);
      setTitleError(false);
      titleField.current?.focus();
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.defaultPrevented) return;
    const { isComposing } = event.nativeEvent;
    if (event.key === 'Enter') {
      confirmingComposition.current = isComposing;
      if (isComposing) {
        // Let the IME handle Enter without submitting the form in the same event.
        window.setTimeout(() => { confirmingComposition.current = false; }, 0);
      } else if (addDisabled && event.target === titleField.current) {
        event.preventDefault();
        setTitleError(true);
      }
      return;
    }
    if (isComposing || event.key !== 'Escape') return;

    event.preventDefault();
    onCancel();
  }

  return (
    <form
      className="task-form"
      id={id}
      aria-label={task ? '编辑任务' : '新增任务'}
      onSubmit={submit}
      onKeyDown={handleKeyDown}
      noValidate
    >
      <div className="field">
        <label className="sr-only" htmlFor={`${fieldId}-title`}>任务标题</label>
        <input
          id={`${fieldId}-title`}
          ref={titleField}
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            if (titleError && event.target.value.trim()) setTitleError(false);
          }}
          aria-invalid={titleError || undefined}
          aria-describedby={titleError ? `${fieldId}-error` : undefined}
          placeholder="任务标题"
          required
        />
        {titleError && <p className="field-error" id={`${fieldId}-error`} role="alert">请输入任务标题。</p>}
      </div>
      {descriptionVisible && (
        <Suspense fallback={<div className="field"><div className="description-editor" aria-busy="true" /></div>}>
          <DescriptionEditor initialValue={task?.description ?? ''} autoFocus={descriptionAdded} onChange={setDescription} />
        </Suspense>
      )}
      <TaskFormOptions
        priority={priority}
        onAddDescription={descriptionVisible ? undefined : () => setDescriptionAdded(true)}
        onSelectPriority={setPriority}
      />
      <div className="form-actions">
        <button
          className="button icon-button task-form-utility"
          type="button"
          aria-label="取消"
          aria-keyshortcuts="Escape"
          title="取消（Esc）"
          onClick={onCancel}
        >
          <span className="plus-icon close-icon" aria-hidden="true" />
        </button>
        <button
          className="button button-primary icon-button"
          type="submit"
          disabled={addDisabled}
          aria-label={saveLabel}
          title={`${saveLabel}（Enter）`}
        >
          <span className={task ? 'check-icon' : 'arrow-up-icon'} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
