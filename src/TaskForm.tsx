import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { QuickAddOptions } from './QuickAddOptions';
import { isTaskPriority, taskPriorityLabels } from './taskPriority';
import type { TaskPriority } from './taskPriority';
import type { Task, TaskInput } from './tasks';

interface TaskFormProps {
  id: string;
  task?: Task;
  onSave: (input: TaskInput) => boolean;
  onCancel: () => void;
}

export function TaskForm({ id, task, onSave, onCancel }: TaskFormProps) {
  const fieldId = useId();
  const titleField = useRef<HTMLInputElement>(null);
  const descriptionField = useRef<HTMLTextAreaElement>(null);
  const confirmingComposition = useRef(false);
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'none');
  const [descriptionVisible, setDescriptionVisible] = useState(false);
  const [titleError, setTitleError] = useState(false);

  useEffect(() => {
    titleField.current?.focus();
  }, []);

  useEffect(() => {
    if (descriptionVisible) descriptionField.current?.focus();
  }, [descriptionVisible]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmingComposition.current) {
      confirmingComposition.current = false;
      return;
    }

    if (!title.trim()) {
      setTitleError(true);
      titleField.current?.focus();
      return;
    }

    if (onSave({ title, description, priority }) && !task) {
      setTitle('');
      setDescription('');
      setPriority('none');
      setDescriptionVisible(false);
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
      }
      return;
    }
    if (task || isComposing || event.key !== 'Escape') return;

    event.preventDefault();
    onCancel();
  }

  return (
    <form
      className={task ? 'task-form' : 'task-form quick-add-form'}
      id={id}
      aria-label={task ? '编辑任务' : '新增任务'}
      onSubmit={submit}
      onKeyDown={handleKeyDown}
      noValidate
    >
      <div className="field">
        <label className={task ? undefined : 'sr-only'} htmlFor={`${fieldId}-title`}>任务标题</label>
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
          placeholder={task ? '例如：预约牙科检查' : '任务标题'}
          required
        />
        {titleError && <p className="field-error" id={`${fieldId}-error`} role="alert">请输入任务标题。</p>}
      </div>
      {(task || descriptionVisible) && (
        <div className="task-form-details">
          <div className="field">
            <label className={task ? undefined : 'sr-only'} htmlFor={`${fieldId}-description`}>
              {task ? <>任务描述 <span>选填</span></> : '描述'}
            </label>
            <textarea
              id={`${fieldId}-description`}
              ref={descriptionField}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={task ? '记录需要留意的细节' : '描述'}
              rows={task ? 3 : 2}
            />
          </div>
          {task && (
            <div className="field priority-field">
              <label htmlFor={`${fieldId}-priority`}>优先级</label>
              <div className="select-control">
                <select
                  id={`${fieldId}-priority`}
                  value={priority}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    if (isTaskPriority(value)) setPriority(value);
                  }}
                >
                  {Object.entries(taskPriorityLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      )}
      {!task && (
        <QuickAddOptions
          priority={priority}
          onAddDescription={descriptionVisible ? undefined : () => setDescriptionVisible(true)}
          onSelectPriority={setPriority}
        />
      )}
      <div className="form-actions">
        {task ? (
          <>
            <button className="button button-secondary" type="button" onClick={onCancel}>取消</button>
            <button className="button button-primary" type="submit">保存修改</button>
          </>
        ) : (
          <>
            <button
              className="button icon-button quick-add-utility"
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
              aria-label="添加任务"
              title="添加任务（Enter）"
            >
              <span className="check-icon" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </form>
  );
}
