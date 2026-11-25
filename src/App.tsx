import { useEffect, useReducer, useRef, useState } from 'react';
import { TaskForm } from './TaskForm';
import { filterTasks, initialTaskState, taskReducer } from './tasks';
import type { Task, TaskFilter, TaskInput } from './tasks';

type ActiveForm = { kind: 'create' } | { kind: 'edit'; taskId: string };

const filters = [
  { value: 'all', label: '全部' },
  { value: 'active', label: '未完成' },
  { value: 'completed', label: '已完成' },
] as const;

const emptyStates: Record<TaskFilter, { title: string; detail: string }> = {
  all: { title: '还没有任务', detail: '点击「新增任务」，记下第一件待办。' },
  active: { title: '没有待完成的任务', detail: '新增或取消勾选的任务会显示在这里。' },
  completed: { title: '还没有已完成的任务', detail: '勾选任务后，它会显示在这里。' },
};

function EmptyTasks({ filter }: { filter: TaskFilter }) {
  const copy = emptyStates[filter];

  return (
    <div className="empty-state">
      <div className="empty-icon" aria-hidden="true">
        <span className="empty-sheet"><i /><i /><i /></span>
      </div>
      <p className="empty-title">{copy.title}</p>
      <p className="empty-detail">{copy.detail}</p>
    </div>
  );
}

export function App() {
  const [{ tasks, undo }, dispatch] = useReducer(taskReducer, initialTaskState);
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [form, setForm] = useState<ActiveForm | null>(null);
  const [notice, setNotice] = useState<{ message: string } | null>(null);
  const formOpener = useRef<HTMLButtonElement>(null);
  const filterGroup = useRef<HTMLDivElement>(null);
  const nextTaskId = useRef(0);

  const visible = filterTasks(tasks, filter);
  const completed = tasks.filter((task) => task.completed).length;
  const totals = { all: tasks.length, active: tasks.length - completed, completed };
  const editingId = form?.kind === 'edit' ? form.taskId : null;
  const creating = form?.kind === 'create';

  useEffect(() => {
    if (!notice) return;

    const timeout = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    if (!undo) return;

    const timeout = window.setTimeout(
      () => dispatch({ type: 'expireUndo', at: undo.expiresAt }),
      Math.max(0, undo.expiresAt - Date.now()),
    );
    return () => window.clearTimeout(timeout);
  }, [undo]);

  function openForm(nextForm: ActiveForm, opener: HTMLButtonElement) {
    formOpener.current = opener;
    setForm(nextForm);
  }

  function focusFilter() {
    filterGroup.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  }

  function closeForm() {
    setForm(null);
    formOpener.current?.focus();
  }

  function selectFilter(nextFilter: TaskFilter) {
    if (editingId && !filterTasks(tasks, nextFilter).some((task) => task.id === editingId)) {
      setForm(null);
    }
    setFilter(nextFilter);
  }

  function addTask(input: TaskInput) {
    nextTaskId.current += 1;
    dispatch({ type: 'add', id: String(nextTaskId.current), input, at: Date.now() });
    if (filter === 'completed') setFilter('active');
    setNotice({ message: '任务已添加' });
    closeForm();
  }

  function editTask(task: Task, input: TaskInput) {
    dispatch({ type: 'edit', id: task.id, input, at: Date.now() });
    setNotice({ message: '修改已保存' });
    closeForm();
  }

  function toggleTask(task: Task) {
    if (filter !== 'all') {
      focusFilter();
      if (editingId === task.id) setForm(null);
    }
    dispatch({ type: 'toggle', id: task.id, at: Date.now() });
  }

  function deleteTask(task: Task) {
    focusFilter();
    if (editingId === task.id) setForm(null);
    setNotice(null);
    dispatch({ type: 'delete', id: task.id, at: Date.now() });
  }

  function restoreTask() {
    const at = Date.now();
    focusFilter();
    if (undo && at < undo.expiresAt) setNotice({ message: '任务已恢复' });
    dispatch({ type: 'undo', at });
  }

  return (
    <main className="page">
      <header className="page-header">
        <div className="page-heading">
          <span className="title-mark" aria-hidden="true"><span /></span>
          <div>
            <h1>我的待办</h1>
            <p className="session-note">任务保存在当前页面，刷新后会清空。</p>
          </div>
        </div>
        <button
          className="button button-primary add-button"
          type="button"
          aria-expanded={creating}
          aria-controls={creating ? 'create-task-form' : undefined}
          onClick={(event) => openForm({ kind: 'create' }, event.currentTarget)}
        >
          <span className="plus-icon" aria-hidden="true" />
          新增任务
        </button>
      </header>

      {creating && (
        <TaskForm id="create-task-form" onSave={addTask} onCancel={closeForm} />
      )}

      <section className="task-board" aria-label="任务列表">
        <div className="board-header">
          <div className="filters" ref={filterGroup} role="group" aria-label="按状态筛选">
            {filters.map(({ value, label }) => (
              <button
                key={value}
                className="filter-button"
                type="button"
                aria-pressed={filter === value}
                onClick={() => selectFilter(value)}
              >
                {label}
                <span className="filter-count">{totals[value]}</span>
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? <EmptyTasks filter={filter} /> : (
          <ul className="task-list">
            {visible.map((task) => {
              const editing = editingId === task.id;
              const editFormId = `edit-task-${task.id}`;

              return (
                <li className={`task${task.completed ? ' task-completed' : ''}`} key={task.id}>
                  <div className="task-row">
                    <label className="completion-control">
                      <input
                        type="checkbox"
                        checked={task.completed}
                        aria-label={`将「${task.title}」标记为${task.completed ? '未完成' : '已完成'}`}
                        onChange={() => toggleTask(task)}
                      />
                    </label>
                    <div className="task-copy">
                      <p className="task-title">{task.title}</p>
                      {task.description && <p className="task-description">{task.description}</p>}
                    </div>
                    <div className="task-actions">
                      <button
                        className="action-button"
                        type="button"
                        aria-label={`编辑「${task.title}」`}
                        aria-expanded={editing}
                        aria-controls={editing ? editFormId : undefined}
                        onClick={(event) => openForm({ kind: 'edit', taskId: task.id }, event.currentTarget)}
                      >编辑</button>
                      <button
                        className="action-button delete-button"
                        type="button"
                        aria-label={`删除「${task.title}」`}
                        onClick={() => deleteTask(task)}
                      >删除</button>
                    </div>
                  </div>
                  {editing && (
                    <TaskForm
                      id={editFormId}
                      task={task}
                      onSave={(input) => editTask(task, input)}
                      onCancel={closeForm}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="sr-only" role="status" aria-atomic="true">
        {notice?.message ?? (undo ? '任务已删除，可以撤销。' : '')}
      </div>
      <div className="toast-stack">
        {notice && <div className="toast" aria-hidden="true"><span className="toast-mark" />{notice.message}</div>}
        {undo && (
          <div className="toast">
            <span aria-hidden="true">任务已删除</span>
            <button className="undo-button" type="button" onClick={restoreTask}>撤销</button>
          </div>
        )}
      </div>
    </main>
  );
}
