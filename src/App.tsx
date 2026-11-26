import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { SortableTaskList } from './SortableTaskList';
import { TaskActions } from './TaskActions';
import { TaskDescription } from './TaskDescription';
import { TaskForm } from './TaskForm';
import { taskPriorityLabels } from './taskPriority';
import { readTasks, saveTasks } from './taskStorage';
import { filterTasks, initialTaskState, searchTasks, sortTasksByCreationTime, sortTasksByPriority, taskReducer, undoDuration } from './tasks';
import type { Task, TaskAction, TaskFilter, TaskInput, TaskState } from './tasks';
import { noticeMotionDuration, useNotices } from './useNotices';
import type { Notice } from './useNotices';

type ActiveForm = { kind: 'create' } | { kind: 'edit'; taskId: string };

const filters = [
  { value: 'all', label: '全部' },
  { value: 'active', label: '未完成' },
  { value: 'completed', label: '已完成' },
] as const;

const sortOptions = {
  default: { label: '默认顺序', sort: undefined },
  priority: { label: '按优先级', sort: sortTasksByPriority },
  createdAt: { label: '按创建时间', sort: sortTasksByCreationTime },
};

type TaskSort = keyof typeof sortOptions;

const emptyStates: Record<TaskFilter, string> = {
  all: '还没有任务',
  active: '没有待完成的任务',
  completed: '还没有已完成的任务',
};

function EmptyTasks({ filter, searching }: { filter: TaskFilter; searching: boolean }) {
  return <p className="empty-state">{searching ? '没有匹配的任务' : emptyStates[filter]}</p>;
}

function loadTaskState(): TaskState | null {
  const tasks = readTasks();
  return tasks === null ? null : { tasks, undo: null };
}

function canUndoNotice(notice: Notice, state: TaskState) {
  const action = notice.undo;
  if (!action) return false;
  if (action.kind === 'delete') return state.undo?.task.id === action.taskId;

  return state.tasks.some((task) => task.id === action.taskId && task.completed);
}

export function App() {
  const [storedState, setStoredState] = useState(loadTaskState);
  // Actions can use the latest committed tasks before React renders them.
  const committedState = useRef(storedState);
  const taskState = storedState ?? initialTaskState;
  const { tasks, undo } = taskState;
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [sort, setSort] = useState<TaskSort>('default');
  const [form, setForm] = useState<ActiveForm | null>(null);
  const { current: currentNotice, outgoing: outgoingNotice, showNotice, dismissNotices } = useNotices();
  const formOpener = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLButtonElement>(null);
  const filterGroup = useRef<HTMLDivElement>(null);
  const searchField = useRef<HTMLInputElement>(null);

  const matchingTasks = searchTasks(tasks, searchQuery);
  const filteredTasks = filterTasks(matchingTasks, filter);
  const visible = sortOptions[sort].sort?.(filteredTasks) ?? filteredTasks;
  const completed = matchingTasks.filter((task) => task.completed).length;
  const totals = { all: matchingTasks.length, active: matchingTasks.length - completed, completed };
  const editingId = form?.kind === 'edit' ? form.taskId : null;
  const creating = form?.kind === 'create';
  const canReorder = sort === 'default' && visible.length > 1;
  const reorderHint = sort !== 'default' && visible.length > 1 ? '切回默认顺序可拖动任务。' : undefined;

  const commitTaskAction = useCallback((action: TaskAction, retry?: Pick<Notice, 'undo' | 'expiresAt'>) => {
    const previous = committedState.current;
    if (!previous) return null;

    const next = taskReducer(previous, action);
    if (next.tasks !== previous.tasks && !saveTasks(next.tasks)) {
      showNotice({ ...retry, message: '无法保存任务，请重试。', error: true });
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

  useLayoutEffect(() => {
    if (form || !returnFocus.current) return;

    const opener = returnFocus.current;
    returnFocus.current = null;
    opener.focus();
  }, [form]);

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
    returnFocus.current = formOpener.current;
    setForm(null);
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
    const previous = committedState.current;
    const id = crypto.getRandomValues(new Uint32Array(4)).join('-');
    const next = commitTaskAction({ type: 'add', id, input, at: Date.now() });
    if (!next || next === previous) return false;

    if (filter === 'completed') setFilter('active');
    showNotice({ message: '任务已添加' });
    return true;
  }

  function editTask(task: Task, input: TaskInput) {
    const next = commitTaskAction({ type: 'edit', id: task.id, input, at: Date.now() });
    if (!next) return false;

    showNotice({ message: '修改已保存' });
    if (searchTasks(next.tasks, searchQuery).some((item) => item.id === task.id)) {
      closeForm();
    } else {
      setForm(null);
      searchField.current?.focus();
    }
    return true;
  }

  function toggleTask(task: Task) {
    const at = Date.now();
    const next = commitTaskAction({ type: 'toggle', id: task.id, at });
    const updatedTask = next?.tasks.find((item) => item.id === task.id);
    if (!updatedTask) return;

    if (updatedTask.completed) {
      showNotice({
        message: '任务已完成',
        undo: { kind: 'completion', taskId: task.id },
        expiresAt: at + undoDuration,
      });
    } else {
      dismissNotices((notice) => notice.undo?.kind === 'completion' && notice.undo.taskId === task.id);
    }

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
    showNotice({ message: '任务已删除', undo: { kind: 'delete', taskId: task.id }, expiresAt: next.undo.expiresAt });
  }

  function undoNotice(notice: Notice) {
    const current = committedState.current;
    const action = notice.undo;
    const at = Date.now();
    if (!current || !action || at >= notice.expiresAt || !canUndoNotice(notice, current)) return;

    const next = commitTaskAction(
      action.kind === 'delete' ? { type: 'undo', at } : { type: 'toggle', id: action.taskId, at },
      { undo: action, expiresAt: notice.expiresAt },
    );
    if (!next) return;

    if (editingId === action.taskId && !filterTasks(next.tasks, filter).some((task) => task.id === editingId)) {
      setForm(null);
    }

    focusFilter();
    if (action.kind === 'delete') showNotice({ message: '任务已恢复' });
    else dismissNotices((item) => item.id === notice.id);
  }

  function moveTask(fromId: string, toId: string) {
    if (!canReorder) return;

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
          <h1>我的待办</h1>
        </div>
        <button
          className="button button-primary icon-button"
          type="button"
          disabled={storedState === null || creating}
          aria-label="新增任务"
          title="新增任务"
          aria-expanded={creating}
          aria-controls={creating ? 'create-task-form' : undefined}
          onClick={(event) => openForm({ kind: 'create' }, event.currentTarget)}
        >
          <span className="plus-icon" aria-hidden="true" />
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
              placeholder="搜索标题或描述"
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
            <label className="sr-only" htmlFor="task-sort">排序</label>
            <div className="select-control">
              <select
                id="task-sort"
                title={reorderHint}
                aria-describedby={reorderHint ? 'task-sort-hint' : undefined}
                value={sort}
                onChange={(event) => setSort(event.currentTarget.value as TaskSort)}
              >
                {Object.entries(sortOptions).map(([value, { label }]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
          </div>
          {reorderHint && <p className="sr-only" id="task-sort-hint">{reorderHint}</p>}
        </div>}

        {storedState === null ? (
          <div className="storage-error">
            <p role="alert">无法读取已保存的任务。</p>
            <button className="button button-secondary" type="button" onClick={retryTaskLoad}>重试</button>
          </div>
        ) : visible.length === 0 ? <EmptyTasks filter={filter} searching={Boolean(searchQuery.trim())} /> : (
          <SortableTaskList
            tasks={visible}
            enabled={canReorder}
            onMove={moveTask}
            renderTask={(task, dragHandle, rowDragEvents) => {
              const editing = editingId === task.id;
              const editFormId = `edit-task-${task.id}`;
              const priorityText = task.priority === 'none' ? undefined : `${taskPriorityLabels[task.priority]}优先级`;
              const priorityId = `task-priority-${task.id}`;
              const openTaskEditor = (opener: HTMLButtonElement) => openForm({ kind: 'edit', taskId: task.id }, opener);

              return (
                <>
                  <div className="task-row" hidden={editing} {...rowDragEvents}>
                    <div className="task-leading">
                      {dragHandle}
                      <label className="completion-control" data-priority={task.priority}>
                        <input
                          type="checkbox"
                          checked={task.completed}
                          aria-label={`将「${task.title}」标记为${task.completed ? '未完成' : '已完成'}`}
                          aria-describedby={priorityText ? priorityId : undefined}
                          onChange={() => toggleTask(task)}
                        />
                        <span className="completion-box" aria-hidden="true" />
                        {priorityText && <span className="sr-only" id={priorityId}>{priorityText}</span>}
                      </label>
                    </div>
                    <div className="task-copy">
                      <button
                        className="task-title"
                        type="button"
                        aria-label={`编辑「${task.title}」`}
                        aria-expanded={editing}
                        aria-controls={editing ? editFormId : undefined}
                        onClick={(event) => openTaskEditor(event.currentTarget)}
                      >{task.title}</button>
                      {task.description && <TaskDescription key={task.description} description={task.description} />}
                    </div>
                    <TaskActions title={task.title} onEdit={openTaskEditor} onDelete={() => deleteTask(task)} />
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
        {currentNotice && (
          <p key={currentNotice.id}>
            {currentNotice.message}
            {canUndoNotice(currentNotice, taskState) && '，可以撤销。'}
          </p>
        )}
      </div>
      <div className="toast-viewport" style={{ '--toast-motion-duration': `${noticeMotionDuration}ms` } as CSSProperties}>
        {[outgoingNotice, currentNotice].filter((notice) => notice !== null).map((notice) => {
          const outgoing = notice === outgoingNotice;
          const title = notice.undo?.kind === 'completion'
            ? tasks.find((task) => task.id === notice.undo?.taskId)?.title
            : undefined;

          return (
            <div
              className={outgoing ? 'toast-layer toast-outgoing' : 'toast-layer'}
              key={notice.id}
              inert={outgoing}
              aria-hidden={outgoing || undefined}
            >
              <div className={notice.error ? 'toast toast-error' : 'toast'}>
                {!notice.error && notice.undo?.kind !== 'delete' && <span className="toast-mark" aria-hidden="true" />}
                <span aria-hidden="true">{notice.message}</span>
                {(outgoing ? notice.undo : canUndoNotice(notice, taskState)) && (
                  <button
                    className="undo-button"
                    type="button"
                    aria-label={title ? `撤销「${title}」的状态更改` : undefined}
                    onClick={outgoing ? undefined : () => undoNotice(notice)}
                  >撤销</button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}
