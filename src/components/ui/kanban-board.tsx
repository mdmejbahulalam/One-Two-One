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
import { GripVertical } from 'lucide-react';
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
  /** Names a card for its drag handle ("Move <label>"); defaults to the card id. */
  cardLabel?: (card: C) => string;
  /** Names the scrolling board region. */
  label?: string;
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

function SortableCard({
  id,
  label,
  onStep,
  children,
}: {
  id: string;
  label: string;
  onStep: (delta: -1 | 1) => void;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'flex items-start gap-2 rounded-md border border-border-subtle bg-panel-solid p-3 text-base text-fg',
        isDragging && 'opacity-60',
      )}
    >
      {/* The handle is the only control that drags, so links inside the card stay separate controls. */}
      <button
        type="button"
        ref={setActivatorNodeRef}
        className="-ml-1 grid size-6 shrink-0 cursor-grab place-items-center rounded-sm text-fg-muted hover:bg-hover hover:text-fg"
        {...attributes}
        {...listeners}
        aria-label={`Move ${label}`}
        aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
        onKeyDown={(e) => {
          if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
            e.preventDefault();
            onStep(e.key === 'ArrowLeft' ? -1 : 1);
            return;
          }
          listeners?.onKeyDown?.(e);
        }}
      >
        <GripVertical className="size-4" aria-hidden />
      </button>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/**
 * Drag-and-drop board. Each card has a drag handle: mouse/touch drag, or keyboard Space to lift,
 * arrows to move, Space to drop; Alt+Left/Right moves the card to the neighbouring column.
 */
export function KanbanBoard<C extends KanbanCard>({
  columns,
  cards,
  renderCard,
  onMove,
  cardLabel,
  label = 'Board',
}: KanbanBoardProps<C>) {
  /** Alt+Left/Right: move a card to the end of the neighbouring column. */
  function step(card: C, delta: -1 | 1) {
    const from = columns.findIndex((c) => c.id === card.columnId);
    const to = columns[from + delta];
    if (!to) return;
    onMove(card.id, to.id, cards.filter((c) => c.columnId === to.id).length);
  }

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
      <div
        className="flex gap-4 overflow-x-auto pb-2"
        role="region"
        aria-label={label}
        tabIndex={0}
      >
        {columns.map((column) => {
          const columnCards = cards.filter((c) => c.columnId === column.id);
          return (
            <Column key={column.id} column={column} count={columnCards.length}>
              <SortableContext
                items={columnCards.map((c) => c.id)}
                strategy={verticalListSortingStrategy}
              >
                {columnCards.map((card) => (
                  <SortableCard
                    key={card.id}
                    id={card.id}
                    label={cardLabel?.(card) ?? card.id}
                    onStep={(d) => {
                      step(card, d);
                    }}
                  >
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
