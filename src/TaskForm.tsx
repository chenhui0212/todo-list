import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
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
  const confirmingComposition = useRef(false);
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'none');
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [titleError, setTitleError] = useState(false);
  const detailsId = `${fieldId}-details`;

  useEffect(() => {
    titleField.current?.focus();
  }, []);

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
      setDetailsExpanded(false);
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
        <label htmlFor={`${fieldId}-title`}>任务标题</label>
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
          placeholder="例如：预约牙科检查"
          required
        />
        {titleError && <p className="field-error" id={`${fieldId}-error`} role="alert">请输入任务标题。</p>}
      </div>
      {!task && (
        <button
          className="button quick-add-options"
          type="button"
          aria-expanded={detailsExpanded}
          aria-controls={detailsExpanded ? detailsId : undefined}
          onClick={() => setDetailsExpanded(!detailsExpanded)}
        >更多设置</button>
      )}
      {(task || detailsExpanded) && (
        <div className="task-form-details" id={detailsId}>
          <div className="field">
            <label htmlFor={`${fieldId}-description`}>任务描述 <span>选填</span></label>
            <textarea
              id={`${fieldId}-description`}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="记录需要留意的细节"
              rows={3}
            />
          </div>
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
        </div>
      )}
      <div className="form-actions">
        <button
          className="button button-secondary"
          type="button"
          aria-keyshortcuts={task ? undefined : 'Escape'}
          onClick={onCancel}
        >{task ? '取消' : '关闭'}</button>
        <button className="button button-primary" type="submit">{task ? '保存修改' : '添加任务'}</button>
      </div>
    </form>
  );
}
