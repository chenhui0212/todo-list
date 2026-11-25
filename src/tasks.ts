export interface Task {
  id: string
  title: string
  description?: string
  completed: boolean
  createdAt: string
  updatedAt: string
}

export interface TaskInput {
  title: string
  description: string
}

export type TaskFilter = 'all' | 'active' | 'completed'

interface DeletedTask {
  task: Task
  nextTaskId: string | undefined
  expiresAt: number
}

export interface TaskState {
  tasks: Task[]
  undo: DeletedTask | null
}

export type TaskAction =
  | { type: 'add'; id: string; input: TaskInput; at: number }
  | { type: 'edit'; id: string; input: TaskInput; at: number }
  | { type: 'toggle'; id: string; at: number }
  | { type: 'delete'; id: string; at: number }
  | { type: 'undo'; at: number }
  | { type: 'expireUndo'; at: number }

const undoDuration = 5_000

export const initialTaskState: TaskState = { tasks: [], undo: null }

function normalizeInput(input: TaskInput): Pick<Task, 'title' | 'description'> {
  const title = input.title.trim()
  const description = input.description.trim()
  return description ? { title, description } : { title }
}

function replaceTask(state: TaskState, replacement: Task): TaskState {
  const tasks = state.tasks.map((task) => (task.id === replacement.id ? replacement : task))
  return { ...state, tasks }
}

export function taskReducer(state: TaskState, action: TaskAction): TaskState {
  switch (action.type) {
    case 'add': {
      const input = normalizeInput(action.input)
      if (!input.title || state.tasks.some((task) => task.id === action.id)) return state
      if (state.undo?.task.id === action.id) return state

      const timestamp = new Date(action.at).toISOString()
      const task: Task = {
        id: action.id,
        ...input,
        completed: false,
        createdAt: timestamp,
        updatedAt: timestamp,
      }
      return { ...state, tasks: [task, ...state.tasks] }
    }
    case 'edit': {
      const task = state.tasks.find((item) => item.id === action.id)
      const input = normalizeInput(action.input)
      if (!task || !input.title) return state
      if (task.title === input.title && task.description === input.description) return state

      return replaceTask(state, {
        id: task.id,
        ...input,
        completed: task.completed,
        createdAt: task.createdAt,
        updatedAt: new Date(action.at).toISOString(),
      })
    }
    case 'toggle': {
      const task = state.tasks.find((item) => item.id === action.id)
      if (!task) return state

      return replaceTask(state, {
        ...task,
        completed: !task.completed,
        updatedAt: new Date(action.at).toISOString(),
      })
    }
    case 'delete': {
      const index = state.tasks.findIndex((task) => task.id === action.id)
      const task = state.tasks[index]
      if (!task) return state

      const tasks = state.tasks.filter((item) => item.id !== action.id)
      const undo = {
        task,
        nextTaskId: state.tasks[index + 1]?.id,
        expiresAt: action.at + undoDuration,
      }
      return { tasks, undo }
    }
    case 'undo': {
      if (!state.undo) return state
      const { task, nextTaskId, expiresAt } = state.undo
      if (action.at >= expiresAt) return { ...state, undo: null }

      const nextIndex = state.tasks.findIndex((item) => item.id === nextTaskId)
      const index = nextIndex === -1 ? state.tasks.length : nextIndex
      const tasks = [...state.tasks.slice(0, index), task, ...state.tasks.slice(index)]
      return { tasks, undo: null }
    }
    case 'expireUndo':
      if (!state.undo || action.at < state.undo.expiresAt) return state
      return { ...state, undo: null }
  }
}

export function filterTasks(tasks: Task[], filter: TaskFilter): Task[] {
  if (filter === 'all') return tasks
  return tasks.filter((task) => task.completed === (filter === 'completed'))
}
