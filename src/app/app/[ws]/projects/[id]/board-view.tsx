'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { KanbanBoard } from '@/components/ui/kanban-board';
import type { SelectOption } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { TaskRow } from '@/features/delivery/queries';
import { formatDueDate } from '@/lib/dates';
import type { ActionResult } from '@/lib/errors';
import { TASK_STATUS_LABELS, TASK_STATUSES, type TaskStatus } from '@/lib/projects/schedule';

type Task = TaskRow & { href: string };
type Card = Task & { columnId: TaskStatus };

export function BoardView({
  tasks,
  members,
  move,
}: {
  tasks: Task[];
  members: SelectOption[];
  move: (taskId: string, input: unknown) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [cards, setCards] = useState<Card[]>(() =>
    tasks.map((t) => ({ ...t, columnId: t.status })),
  );
  const [announce, setAnnounce] = useState('');
  const [, start] = useTransition();
  const owner = (id: string | null) => members.find((m) => m.value === id)?.label;

  function onMove(cardId: string, toColumnId: string, toIndex: number) {
    const status = TASK_STATUSES.find((s) => s === toColumnId);
    const card = cards.find((c) => c.id === cardId);
    if (!status || !card) return;
    const rest = cards.filter((c) => c.id !== cardId);
    const column = rest.filter((c) => c.columnId === status);
    column.splice(Math.min(toIndex, column.length), 0, { ...card, columnId: status, status });
    const previous = cards;
    setCards([...rest.filter((c) => c.columnId !== status), ...column]);
    setAnnounce(`${card.title} moved to ${TASK_STATUS_LABELS[status]}.`);
    start(async () => {
      const r = await move(cardId, { status, order: column.map((c) => c.id) });
      if (r.ok) router.refresh();
      else {
        setCards(previous);
        toast.error(r.error.message);
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-fg-secondary">
        Drag cards, or focus one and press Alt + ← / → to move it between columns.
      </p>
      <p className="sr-only" aria-live="polite" data-testid="board-announcement">
        {announce}
      </p>
      <KanbanBoard
        label="Task board"
        columns={TASK_STATUSES.map((s) => ({ id: s, title: TASK_STATUS_LABELS[s] }))}
        cards={cards}
        onMove={onMove}
        cardLabel={(c) => `${c.title}, ${TASK_STATUS_LABELS[c.columnId]}`}
        renderCard={(c) => (
          <div className="flex flex-col gap-1">
            <Link
              href={c.href}
              className="font-medium"
              onPointerDown={(e) => {
                e.stopPropagation();
              }}
            >
              {c.title}
            </Link>
            <span className="text-sm text-fg-secondary">
              {[
                owner(c.assigneeId),
                c.dueDate ? `Due ${formatDueDate(c.dueDate)}` : null,
                c.priority === 'urgent' || c.priority === 'high' ? c.priority : null,
              ]
                .filter(Boolean)
                .join(' · ') || 'No owner'}
            </span>
          </div>
        )}
      />
    </div>
  );
}
