export const taskPriorityLabels = {
  none: '无',
  high: '高',
  medium: '中',
  low: '低',
} as const;

export type TaskPriority = keyof typeof taskPriorityLabels;

export function isTaskPriority(value: unknown): value is TaskPriority {
  return typeof value === 'string' && Object.hasOwn(taskPriorityLabels, value);
}
