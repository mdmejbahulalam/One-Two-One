'use client';

import {
  closestCorners,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface KanbanColumn {
  id: string;
  title: string;
}

export interface KanbanCard {
  id: string;
  columnId: string;
}

interface KanbanBoardProps<C extends KanbanCard> {
  columns: KanbanColumn[];
  cards: C[];
  renderCard: (card: C) => ReactNode;
  /** Called when a card is dropped in a column (possibly the same one), with its new index. */
  onMove: (cardId: string, toColumnId: string, toIndex: number) => void;
}

function Column({
  column,
  count,
  children,
}: {
  column: KanbanColumn;
  count: number;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `column:${column.id}` });
  return (
    <section aria-label={column.title} className="flex w-72 shrink-0 flex-col gap-2">
      <h3 className="flex items-center gap-2 px-1 text-sm font-medium text-fg-secondary">
        {column.title}
        <span className="num text-fg-muted">{count}</span>
      </h3>
      <div
        ref={setNodeRef}
        className={cn(
          'flex min-h-24 flex-col gap-2 rounded-lg border border-border-subtle bg-raised/60 p-2',
          isOver && 'border-accent',
        )}
      >
        {children}
      </div>
    </section>
  );
}

function SortableCard({ id, children }: { id: string; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'rounded-md border border-border-subtle bg-panel-solid p-3 text-base text-fg',
        isDragging && 'opacity-60',
      )}
      {...attributes}
      {...listeners}
    >
      {children}
    </div>
  );
}

/** Drag-and-drop board (mouse, touch and keyboard: Space to lift, arrows to move). */
export function KanbanBoard<C extends KanbanCard>({
  columns,
  cards,
  renderCard,
  onMove,
}: KanbanBoardProps<C>) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over) return;
    const cardId = String(active.id);
    const overId = String(over.id);
    if (overId.startsWith('column:')) {
      const columnId = overId.slice('column:'.length);
      onMove(
        cardId,
        columnId,
        cards.filter((c) => c.columnId === columnId && c.id !== cardId).length,
      );
      return;
    }
    const target = cards.find((c) => c.id === overId);
    if (!target) return;
    const inColumn = cards.filter((c) => c.columnId === target.columnId);
    onMove(
      cardId,
      target.columnId,
      inColumn.findIndex((c) => c.id === overId),
    );
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={onDragEnd}>
      <div className="flex gap-4 overflow-x-auto pb-2">
        {columns.map((column) => {
          const columnCards = cards.filter((c) => c.columnId === column.id);
          return (
            <Column key={column.id} column={column} count={columnCards.length}>
              <SortableContext
                items={columnCards.map((c) => c.id)}
                strategy={verticalListSortingStrategy}
              >
                {columnCards.map((card) => (
                  <SortableCard key={card.id} id={card.id}>
                    {renderCard(card)}
                  </SortableCard>
                ))}
              </SortableContext>
            </Column>
          );
        })}
      </div>
    </DndContext>
  );
}
