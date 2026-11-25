import { useCallback, useEffect, useRef, useState } from 'react';
import { SortableTaskList } from './SortableTaskList';
import { TaskForm } from './TaskForm';
import { taskPriorityLabels } from './taskPriority';
import { readTasks, saveTasks } from './taskStorage';
import { filterTasks, initialTaskState, searchTasks, sortTasksByPriority, taskReducer } from './tasks';
import type { Task, TaskAction, TaskFilter, TaskInput, TaskState } from './tasks';
import { useNotices } from './useNotices';
import type { Notice } from './useNotices';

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

function EmptyTasks({ filter, searching }: { filter: TaskFilter; searching: boolean }) {
  const copy = searching
    ? { title: '没有匹配的任务', detail: '试试其他关键词或切换状态筛选。' }
    : emptyStates[filter];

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

function loadTaskState(): TaskState | null {
  const tasks = readTasks();
  return tasks === null ? null : { tasks, undo: null };
}

export function App() {
  const [storedState, setStoredState] = useState(loadTaskState);
  // Actions can use the latest committed tasks before React renders them.
  const committedState = useRef(storedState);
  const { tasks, undo } = storedState ?? initialTaskState;
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [sortByPriority, setSortByPriority] = useState(false);
  const [form, setForm] = useState<ActiveForm | null>(null);
  const { notices, showNotice, dismissNotice } = useNotices();
  const formOpener = useRef<HTMLButtonElement>(null);
  const filterGroup = useRef<HTMLDivElement>(null);
  const searchField = useRef<HTMLInputElement>(null);

  const matchingTasks = searchTasks(tasks, searchQuery);
  const filteredTasks = filterTasks(matchingTasks, filter);
  const visible = sortByPriority ? sortTasksByPriority(filteredTasks) : filteredTasks;
  const completed = matchingTasks.filter((task) => task.completed).length;
  const totals = { all: matchingTasks.length, active: matchingTasks.length - completed, completed };
  const editingId = form?.kind === 'edit' ? form.taskId : null;
  const creating = form?.kind === 'create';

  const commitTaskAction = useCallback((action: TaskAction) => {
    const previous = committedState.current;
    if (!previous) return null;

    const next = taskReducer(previous, action);
    if (next.tasks !== previous.tasks && !saveTasks(next.tasks)) {
      showNotice({ message: '无法保存任务，请重试。', error: true });
      return null;
    }

    if (next !== previous) {
      committedState.current = next;
      setStoredState(next);
    }
    return next;
  }, [showNotice]);

  useEffect(() => {
    if (!undo) return;

    const timeout = window.setTimeout(
      () => commitTaskAction({ type: 'expireUndo', at: undo.expiresAt }),
      Math.max(0, undo.expiresAt - Date.now()),
    );
    return () => window.clearTimeout(timeout);
  }, [undo, commitTaskAction]);

  function retryTaskLoad() {
    const restored = loadTaskState();
    if (!restored) return;

    committedState.current = restored;
    setStoredState(restored);
  }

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

  function updateSearch(nextQuery: string) {
    if (editingId && !searchTasks(tasks, nextQuery).some((task) => task.id === editingId)) {
      setForm(null);
    }
    setSearchQuery(nextQuery);
  }

  function selectFilter(nextFilter: TaskFilter) {
    if (editingId && !filterTasks(matchingTasks, nextFilter).some((task) => task.id === editingId)) {
      setForm(null);
    }
    setFilter(nextFilter);
  }

  function addTask(input: TaskInput) {
    const id = crypto.getRandomValues(new Uint32Array(4)).join('-');
    if (!commitTaskAction({ type: 'add', id, input, at: Date.now() })) return;

    if (filter === 'completed') setFilter('active');
    showNotice({ message: '任务已添加' });
    closeForm();
  }

  function editTask(task: Task, input: TaskInput) {
    const next = commitTaskAction({ type: 'edit', id: task.id, input, at: Date.now() });
    if (!next) return;

    showNotice({ message: '修改已保存' });
    if (searchTasks(next.tasks, searchQuery).some((item) => item.id === task.id)) {
      closeForm();
    } else {
      setForm(null);
      searchField.current?.focus();
    }
  }

  function toggleTask(task: Task) {
    if (!commitTaskAction({ type: 'toggle', id: task.id, at: Date.now() })) return;

    if (filter !== 'all') {
      focusFilter();
      if (editingId === task.id) setForm(null);
    }
  }

  function deleteTask(task: Task) {
    const previous = committedState.current;
    const next = commitTaskAction({ type: 'delete', id: task.id, at: Date.now() });
    if (!next?.undo || next === previous) return;

    focusFilter();
    if (editingId === task.id) setForm(null);
    showNotice({ message: '任务已删除', undoTaskId: task.id, expiresAt: next.undo.expiresAt });
  }

  function restoreTask(notice: Notice) {
    const deletion = committedState.current?.undo;
    if (!deletion || deletion.task.id !== notice.undoTaskId) return;

    const at = Date.now();
    if (!commitTaskAction({ type: 'undo', at })) return;

    focusFilter();
    dismissNotice(notice.id);
    if (at < deletion.expiresAt) showNotice({ message: '任务已恢复' });
  }

  function moveTask(fromId: string, toId: string) {
    if (sortByPriority) return;

    const previous = committedState.current;
    const next = commitTaskAction({
      type: 'reorder',
      visibleIds: visible.map((task) => task.id),
      fromId,
      toId,
    });
    if (next && next !== previous) showNotice({ message: '任务顺序已保存' });
  }

  return (
    <main className="page">
      <header className="page-header">
        <div className="page-heading">
          <span className="title-mark" aria-hidden="true"><span /></span>
          <div>
            <h1>我的待办</h1>
            <p className="session-note">任务会自动保存在此浏览器中。</p>
          </div>
        </div>
        <button
          className="button button-primary add-button"
          type="button"
          disabled={storedState === null}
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
        {storedState && <div className="board-header">
          <div className="task-search">
            <span className="search-icon" aria-hidden="true" />
            <input
              ref={searchField}
              type="search"
              aria-label="搜索任务"
              placeholder="搜索任务标题或描述"
              value={searchQuery}
              onChange={(event) => updateSearch(event.currentTarget.value)}
            />
            {searchQuery && (
              <button
                className="clear-search"
                type="button"
                aria-label="清除搜索"
                onClick={() => {
                  updateSearch('');
                  searchField.current?.focus();
                }}
              >清除</button>
            )}
          </div>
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
          <div className="sort-control">
            <label htmlFor="task-sort">排序</label>
            <div className="select-control">
              <select
                id="task-sort"
                value={sortByPriority ? 'priority' : 'default'}
                onChange={(event) => setSortByPriority(event.currentTarget.value === 'priority')}
              >
                <option value="default">默认顺序</option>
                <option value="priority">按优先级</option>
              </select>
            </div>
          </div>
          {sortByPriority && visible.length > 1 && (
            <p className="reorder-hint">切换到「默认顺序」可拖动任务。</p>
          )}
        </div>}

        {storedState === null ? (
          <div className="storage-error">
            <p role="alert">无法读取已保存的任务。</p>
            <button className="button button-secondary" type="button" onClick={retryTaskLoad}>重试</button>
          </div>
        ) : visible.length === 0 ? <EmptyTasks filter={filter} searching={Boolean(searchQuery.trim())} /> : (
          <SortableTaskList
            tasks={visible}
            enabled={!sortByPriority && visible.length > 1}
            onMove={moveTask}
            renderTask={(task, dragHandle) => {
              const editing = editingId === task.id;
              const editFormId = `edit-task-${task.id}`;

              return (
                <>
                  <div className="task-row">
                    <div className="task-leading">
                      {dragHandle}
                      <label className="completion-control">
                        <input
                          type="checkbox"
                          checked={task.completed}
                          aria-label={`将「${task.title}」标记为${task.completed ? '未完成' : '已完成'}`}
                          onChange={() => toggleTask(task)}
                        />
                      </label>
                    </div>
                    <div className="task-copy">
                      <div className="task-heading">
                        <p className="task-title">{task.title}</p>
                        {task.priority !== 'none' && (
                          <span className={`task-priority task-priority-${task.priority}`}>
                            {taskPriorityLabels[task.priority]}优先级
                          </span>
                        )}
                      </div>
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
                </>
              );
            }}
          />
        )}
      </section>

      <div className="sr-only" role="status" aria-atomic="false" aria-relevant="additions">
        {notices.map((notice) => (
          <p key={notice.id}>
            {notice.message}
            {undo && notice.undoTaskId === undo.task.id && '，可以撤销。'}
          </p>
        ))}
      </div>
      <div className="toast-stack">
        {notices.map((notice) => (
          <div className={notice.error ? 'toast toast-error' : 'toast'} key={notice.id}>
            {!notice.error && !notice.undoTaskId && <span className="toast-mark" aria-hidden="true" />}
            <span aria-hidden="true">{notice.message}</span>
            {undo && notice.undoTaskId === undo.task.id && (
              <button className="undo-button" type="button" onClick={() => restoreTask(notice)}>撤销</button>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}
