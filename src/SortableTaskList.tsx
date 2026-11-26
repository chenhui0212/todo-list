import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  pointerWithin,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { CollisionDetection, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { HTMLAttributes, ReactNode } from 'react';
import type { Task } from './tasks';

type RowDragEvents = Pick<HTMLAttributes<HTMLDivElement>, 'onPointerDown' | 'onTouchStart'>;

interface SortableTaskListProps {
  tasks: Task[];
  enabled: boolean;
  onMove: (fromId: string, toId: string) => void;
  renderTask: (task: Task, dragHandle: ReactNode, rowDragEvents?: RowDragEvents) => ReactNode;
}

const detectTask: CollisionDetection = (args) => (
  args.pointerCoordinates ? pointerWithin(args) : closestCenter(args)
);

function isRowDragTarget(target: EventTarget) {
  return target instanceof Element && !target.closest('.completion-control, .task-actions, .drag-handle');
}

function SortableTask({ task, enabled, renderTask }: {
  task: Task;
  enabled: boolean;
  renderTask: SortableTaskListProps['renderTask'];
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: { draggable: !enabled, droppable: !enabled },
  });

  const dragHandle = enabled ? (
    <button
      ref={setActivatorNodeRef}
      type="button"
      className="drag-handle"
      {...attributes}
      {...listeners}
      aria-label={`拖动「${task.title}」`}
    />
  ) : null;
  const rowDragEvents: RowDragEvents | undefined = enabled && listeners ? {
    onPointerDown(event) {
      if (event.pointerType !== 'touch' && isRowDragTarget(event.target)) listeners.onPointerDown?.(event);
    },
    onTouchStart(event) {
      if (isRowDragTarget(event.target)) listeners.onTouchStart?.(event);
    },
  } : undefined;

  return (
    <li
      ref={setNodeRef}
      className={`task${task.completed ? ' task-completed' : ''}${isDragging ? ' task-dragging' : ''}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      {renderTask(task, dragHandle, rowDragEvents)}
    </li>
  );
}

export function SortableTaskList({ tasks, enabled, onMove, renderTask }: SortableTaskListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const taskIds = tasks.map((task) => task.id);

  function finishDrag({ active, over }: DragEndEvent) {
    if (!enabled || !over || active.id === over.id) return;

    const fromId = taskIds.find((id) => id === active.id);
    const toId = taskIds.find((id) => id === over.id);
    if (fromId && toId) onMove(fromId, toId);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={detectTask}
      onDragEnd={finishDrag}
      accessibility={{
        screenReaderInstructions: {
          draggable: '按空格或回车拿起任务，用上下方向键移动，再按空格或回车放下。按 Escape 取消。',
        },
        announcements: {
          onDragStart({ active }) {
            const task = tasks.find((item) => item.id === active.id);
            return task ? `已拿起「${task.title}」。` : '已拿起任务。';
          },
          onDragOver({ active, over }) {
            if (!over || active.id === over.id) return;
            const index = taskIds.findIndex((id) => id === over.id);
            if (index >= 0) return `已移到第 ${index + 1} 项附近。`;
          },
          onDragEnd({ over }) {
            return over ? '拖动已结束。' : '已取消拖动。';
          },
          onDragCancel() {
            return '已取消拖动。';
          },
        },
      }}
    >
      <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
        <ul className="task-list">
          {tasks.map((task) => (
            <SortableTask key={task.id} task={task} enabled={enabled} renderTask={renderTask} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
