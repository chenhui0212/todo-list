import { describe, expect, it } from 'vitest'
import { filterTasks, initialTaskState, searchTasks, sortTasksByCreationTime, sortTasksByPriority, taskReducer } from './tasks'
import type { TaskPriority } from './taskPriority'
import type { TaskState } from './tasks'

const start = Date.UTC(2026, 10, 25, 1)
const startIso = '2026-11-25T01:00:00.000Z'

function addTask(state: TaskState, id: string, title = id, description = '', priority?: TaskPriority): TaskState {
  return taskReducer(state, { type: 'add', id, input: { title, description, priority }, at: start })
}

describe('taskReducer', () => {
  it('rejects a blank title and adds a normalized task at the top', () => {
    expect(addTask(initialTaskState, 'empty', '  \n ')).toBe(initialTaskState)

    const existing = addTask(initialTaskState, 'older')
    const state = addTask(existing, 'newer', '  买菜  ', '   ')

    expect(state.tasks).toStrictEqual([
      { id: 'newer', title: '买菜', priority: 'none', completed: false, createdAt: startIso, updatedAt: startIso },
      ...existing.tasks,
    ])
    expect(addTask(state, 'newer', '重复任务')).toBe(state)
  })

  it('preserves identity and creation time when changing content', () => {
    const withDescription = addTask(initialTaskState, 'one', '预约洗牙', '记得问时间', 'low')
    const state = addTask(withDescription, 'two')
    const edited = taskReducer(state, {
      type: 'edit', id: 'one', input: { title: '  预约复诊 ', description: '' }, at: start + 1_000,
    })

    expect(edited.tasks).toStrictEqual([
      state.tasks[0],
      {
        id: 'one',
        title: '预约复诊',
        priority: 'low',
        completed: false,
        createdAt: startIso,
        updatedAt: '2026-11-25T01:00:01.000Z',
      },
    ])
    expect(taskReducer(edited, {
      type: 'edit', id: 'one', input: { title: ' 预约复诊 ', description: '  ' }, at: start + 2_000,
    })).toBe(edited)
    expect(taskReducer(edited, {
      type: 'edit', id: 'one', input: { title: '  ', description: '忽略' }, at: start + 2_000,
    })).toBe(edited)
  })

  it('updates the timestamp when changing only priority and can clear it', () => {
    const state = addTask(initialTaskState, 'one', '预约', '', 'high')
    expect(state.tasks[0].priority).toBe('high')

    const changed = taskReducer(state, {
      type: 'edit', id: 'one', input: { title: '预约', description: '', priority: 'medium' }, at: start + 1_000,
    })
    expect(changed.tasks[0]).toEqual({
      ...state.tasks[0], priority: 'medium', updatedAt: '2026-11-25T01:00:01.000Z',
    })

    const cleared = taskReducer(changed, {
      type: 'edit', id: 'one', input: { title: '预约', description: '', priority: 'none' }, at: start + 2_000,
    })
    expect(cleared.tasks[0]).toEqual({
      ...state.tasks[0], priority: 'none', updatedAt: '2026-11-25T01:00:02.000Z',
    })
  })

  it('updates only the completion state and update time when toggling', () => {
    const state = addTask(initialTaskState, 'one', '预约', '', 'medium')
    const complete = taskReducer(state, { type: 'toggle', id: 'one', at: start + 1_000 })
    const incomplete = taskReducer(complete, { type: 'toggle', id: 'one', at: start + 2_000 })

    expect(complete.tasks[0]).toEqual({
      ...state.tasks[0], completed: true, updatedAt: '2026-11-25T01:00:01.000Z',
    })
    expect(incomplete.tasks[0]).toEqual({
      ...state.tasks[0], completed: false, updatedAt: '2026-11-25T01:00:02.000Z',
    })
  })

  it('moves only visible tasks while retaining hidden slots, task records, and the pending undo', () => {
    const ordered = ['e', 'd', 'c', 'b', 'a', 'removed'].reduce(
      (state, id) => addTask(state, id), initialTaskState,
    )
    const state = taskReducer(ordered, { type: 'delete', id: 'removed', at: start + 1_000 })
    const visibleIds = ['a', 'c', 'e']
    const movedUp = taskReducer(state, { type: 'reorder', visibleIds, fromId: 'e', toId: 'a' })

    expect(movedUp.tasks).toEqual([
      state.tasks[4], state.tasks[1], state.tasks[0], state.tasks[3], state.tasks[2],
    ])
    expect(movedUp.tasks[0]).toBe(state.tasks[4])
    expect(movedUp.undo).toBe(state.undo)

    const movedDown = taskReducer(movedUp, { type: 'reorder', visibleIds, fromId: 'e', toId: 'c' })
    expect(movedDown.tasks).toEqual(state.tasks)
    expect(state.tasks.map((task) => task.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('ignores a reorder with the same, hidden, or missing source or destination', () => {
    const state = addTask(addTask(initialTaskState, 'visible'), 'hidden')
    const visibleIds = ['visible', 'missing']

    for (const [fromId, toId] of [
      ['visible', 'visible'], ['visible', 'hidden'], ['hidden', 'visible'],
      ['visible', 'missing'], ['missing', 'visible'],
    ]) {
      expect(taskReducer(state, { type: 'reorder', visibleIds, fromId, toId })).toBe(state)
    }
  })

  it('restores the deleted record and its relative position after an insertion', () => {
    const first = addTask(initialTaskState, 'first')
    const second = addTask(first, 'second', '买药', '', 'high')
    const complete = taskReducer(second, { type: 'toggle', id: 'second', at: start + 1_000 })
    const removed = taskReducer(complete, { type: 'delete', id: 'second', at: start + 2_000 })

    expect(removed.tasks).toEqual(first.tasks)
    expect(removed.undo?.expiresAt).toBe(start + 7_000)

    const inserted = addTask(removed, 'third')
    const restored = taskReducer(inserted, { type: 'undo', at: start + 6_999 })
    expect(restored.tasks).toEqual([inserted.tasks[0], ...complete.tasks])
    expect(restored.undo).toBeNull()
  })

  it('keeps only the latest deletion available for undo', () => {
    const first = addTask(initialTaskState, 'first')
    const second = addTask(first, 'second')
    const removedFirst = taskReducer(second, { type: 'delete', id: 'first', at: start + 1_000 })
    const removedSecond = taskReducer(removedFirst, { type: 'delete', id: 'second', at: start + 2_000 })

    const inserted = addTask(removedSecond, 'third')
    const restored = taskReducer(inserted, { type: 'undo', at: start + 3_000 })
    expect(restored.tasks.map((task) => task.id)).toEqual(['third', 'second'])
  })

  it('drops undo at the five-second deadline', () => {
    const state = addTask(initialTaskState, 'one')
    const removed = taskReducer(state, { type: 'delete', id: 'one', at: start })

    expect(taskReducer(removed, { type: 'expireUndo', at: start + 4_999 })).toBe(removed)
    expect(taskReducer(removed, { type: 'expireUndo', at: start + 5_000 })).toEqual(initialTaskState)
    expect(taskReducer(removed, { type: 'undo', at: start + 5_000 })).toEqual(initialTaskState)
  })
})

describe('filterTasks', () => {
  it('selects tasks by completion status without changing their order', () => {
    const first = addTask(initialTaskState, 'first')
    const second = addTask(first, 'second')
    const third = addTask(second, 'third')
    const { tasks } = taskReducer(third, { type: 'toggle', id: 'second', at: start + 1_000 })

    expect(filterTasks(tasks, 'all').map((task) => task.id)).toEqual(['third', 'second', 'first'])
    expect(filterTasks(tasks, 'active').map((task) => task.id)).toEqual(['third', 'first'])
    expect(filterTasks(tasks, 'completed').map((task) => task.id)).toEqual(['second'])
  })
})

describe('searchTasks', () => {
  it('matches title and description substrings in source order, ignoring case and surrounding spaces', () => {
    const first = addTask(initialTaskState, 'description-match', '买菜', 'Bring the RECEIPT')
    const second = addTask(first, 'no-match', '准备会议')
    const { tasks } = addTask(second, 'title-match', 'Save an eReceipt')

    expect(searchTasks(tasks, '  receipt  ').map((task) => task.id)).toEqual([
      'title-match', 'description-match',
    ])
  })

  it('keeps all tasks for blank queries and returns an empty list when no task matches', () => {
    const { tasks } = addTask(initialTaskState, 'one', '买牛奶')

    expect(searchTasks(tasks, ' \t\n ')).toBe(tasks)
    expect(searchTasks(tasks, '会议')).toEqual([])
  })
})

describe('sortTasksByPriority', () => {
  it('orders all priority levels, preserving ties and the source order', () => {
    const entries: [string, TaskPriority][] = [
      ['low', 'low'],
      ['high-z', 'high'],
      ['none', 'none'],
      ['medium', 'medium'],
      ['high-a', 'high'],
    ]
    const tasks = entries.map(([id, priority]) => ({
      id, title: id, priority, completed: false, createdAt: startIso, updatedAt: startIso,
    }))

    expect(sortTasksByPriority(tasks).map((task) => task.id)).toEqual([
      'high-z', 'high-a', 'medium', 'low', 'none',
    ])
    expect(tasks.map((task) => task.id)).toEqual(entries.map(([id]) => id))
  })
})

describe('sortTasksByCreationTime', () => {
  it('orders by creation time, preserving ties and the source order', () => {
    const entries = [
      ['old', '2026-11-25T01:00:00Z', '2026-11-25T01:00:02Z'],
      ['tie-first', '2026-11-25T01:00:00.1Z', '2026-11-25T01:00:00.1Z'],
      ['new', '2026-11-25T01:00:01Z', '2026-11-25T01:00:01Z'],
      ['tie-second', '2026-11-25T01:00:00.100Z', '2026-11-25T01:00:00.100Z'],
    ]
    const tasks = entries.map(([id, createdAt, updatedAt]) => ({
      id, title: id, priority: 'none' as const, completed: false, createdAt, updatedAt,
    }))

    expect(sortTasksByCreationTime(tasks).map((task) => task.id)).toEqual(['new', 'tie-first', 'tie-second', 'old'])
    expect(tasks.map((task) => task.id)).toEqual(entries.map(([id]) => id))
  })
})
