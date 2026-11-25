import type { Task } from './tasks';

export const TASK_STORAGE_KEY = 'todo-list.tasks';
const storageVersion = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUtcTimestamp(value: unknown): boolean {
  if (typeof value !== 'string') return false;

  const parts = /^((?:\d{4}|[+-]\d{6})-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?Z$/.exec(value);
  if (!parts) return false;

  const date = new Date(value);
  const milliseconds = (parts[2] ?? '').padEnd(3, '0');
  return Number.isFinite(date.getTime()) && date.toISOString() === `${parts[1]}.${milliseconds}Z`;
}

function isTask(value: unknown): value is Task {
  return isRecord(value)
    && typeof value.id === 'string' && value.id.trim().length > 0
    && typeof value.title === 'string' && value.title.trim().length > 0
    && (value.description === undefined || typeof value.description === 'string')
    && typeof value.completed === 'boolean'
    && isUtcTimestamp(value.createdAt)
    && isUtcTimestamp(value.updatedAt);
}

export function readTasks(storage?: Pick<Storage, 'getItem'>): Task[] | null {
  try {
    const value = (storage ?? window.localStorage).getItem(TASK_STORAGE_KEY);
    if (value === null) return [];

    const snapshot: unknown = JSON.parse(value);
    if (!isRecord(snapshot) || snapshot.version !== storageVersion) return null;

    const { tasks } = snapshot;
    if (!Array.isArray(tasks) || !tasks.every(isTask)) return null;
    if (new Set(tasks.map((task) => task.id)).size !== tasks.length) return null;

    return tasks;
  } catch {
    return null;
  }
}

export function saveTasks(tasks: Task[], storage?: Pick<Storage, 'setItem'>): boolean {
  try {
    (storage ?? window.localStorage).setItem(
      TASK_STORAGE_KEY,
      JSON.stringify({ version: storageVersion, tasks }),
    );
    return true;
  } catch {
    return false;
  }
}
