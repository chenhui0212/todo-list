import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { isTaskPriority, taskPriorityLabels } from './taskPriority';
import type { TaskPriority } from './taskPriority';
import type { Task, TaskInput } from './tasks';

interface TaskFormProps {
  id: string;
  task?: Task;
  onSave: (input: TaskInput) => void;
  onCancel: () => void;
}

export function TaskForm({ id, task, onSave, onCancel }: TaskFormProps) {
  const fieldId = useId();
  const titleField = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'none');
  const [titleError, setTitleError] = useState(false);

  useEffect(() => {
    titleField.current?.focus();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!title.trim()) {
      setTitleError(true);
      titleField.current?.focus();
      return;
    }

    onSave({ title, description, priority });
  }

  return (
    <form className="task-form" id={id} aria-label={task ? '编辑任务' : '新增任务'} onSubmit={submit} noValidate>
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
        <div className="priority-control">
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
      <div className="form-actions">
        <button className="button button-secondary" type="button" onClick={onCancel}>取消</button>
        <button className="button button-primary" type="submit">{task ? '保存修改' : '添加任务'}</button>
      </div>
    </form>
  );
}
