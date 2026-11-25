import { describe, expect, it, vi } from 'vitest';
import { readTasks, saveTasks, TASK_STORAGE_KEY } from './taskStorage';
import type { Task } from './tasks';

const task: Task = {
  id: 'first',
  title: '预约洗牙',
  description: '确认周六上午是否有空位',
  completed: true,
  priority: 'high',
  createdAt: '2026-11-25T01:00:00.000Z',
  updatedAt: '2026-11-25T01:15:00.000Z',
};

describe('task storage', () => {
  it('round-trips ordered tasks under a versioned storage key', () => {
    const tasks: Task[] = [
      { id: 'second', title: '买菜', completed: false, priority: 'low', createdAt: task.updatedAt, updatedAt: task.updatedAt },
      task,
    ];
    const entries = new Map<string, string>();
    const storage = {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => { entries.set(key, value); },
    };

    expect(saveTasks(tasks, storage)).toBe(true);
    expect(entries.get(TASK_STORAGE_KEY)).toBe(JSON.stringify({ version: 1, tasks }));
    expect(readTasks(storage)).toStrictEqual(tasks);
  });

  it('defaults missing priorities to none while preserving existing priorities and order', () => {
    const legacyTask = { ...task, id: 'legacy', priority: undefined };
    const raw = JSON.stringify({ version: 1, tasks: [legacyTask, task] });
    const storage = { getItem: () => raw, setItem: vi.fn() };

    expect(readTasks(storage)).toStrictEqual([{ ...legacyTask, priority: 'none' }, task]);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('loads an empty task list when the key is absent', () => {
    const storage = { getItem: vi.fn(() => null) };
    expect(readTasks(storage)).toEqual([]);
    expect(storage.getItem).toHaveBeenCalledWith(TASK_STORAGE_KEY);
  });

  it.each([
    ['malformed JSON', '{'],
    ['unknown version', JSON.stringify({ version: 2, tasks: [task] })],
    ['invalid task array', JSON.stringify({ version: 1, tasks: {} })],
    ['duplicate IDs', JSON.stringify({ version: 1, tasks: [task, { ...task, title: '重复' }] })],
  ])('rejects %s and leaves the stored value intact', (_name, raw) => {
    const storage = { getItem: () => raw, setItem: vi.fn() };
    expect(readTasks(storage)).toBeNull();
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it.each([
    { id: ' ' },
    { title: '\t' },
    { description: null },
    { completed: 'true' },
    { priority: 'urgent' },
    { priority: null },
    { createdAt: undefined },
    { createdAt: '2026-02-30T01:00:00.000Z' },
    { updatedAt: '2026-11-25T01:15:00' },
  ])('rejects invalid task fields %j', (fields) => {
    const raw = JSON.stringify({ version: 1, tasks: [{ ...task, ...fields }] });
    expect(readTasks({ getItem: () => raw })).toBeNull();
  });

  it('accepts UTC timestamps without fractional seconds', () => {
    const tasks = [{ ...task, createdAt: '2026-11-25T01:00:00Z' }];
    expect(readTasks({ getItem: () => JSON.stringify({ version: 1, tasks }) })).toStrictEqual(tasks);
  });

  it('returns a failure when storage access throws', () => {
    const storage = {
      getItem() { throw new Error('Storage access denied'); },
      setItem() { throw new Error('Storage quota exceeded'); },
    };
    expect(readTasks(storage)).toBeNull();
    expect(saveTasks([task], storage)).toBe(false);
  });

  it('returns a failure when obtaining window.localStorage throws', () => {
    vi.stubGlobal('window', {
      get localStorage() { throw new Error('Storage access denied'); },
    });
    try {
      expect(readTasks()).toBeNull();
      expect(saveTasks([task])).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
