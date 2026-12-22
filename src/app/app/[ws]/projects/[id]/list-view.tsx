'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Select, type SelectOption } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { MilestoneRow, TaskRow } from '@/features/delivery/queries';
import { formatDueDate } from '@/lib/dates';
import type { ActionResult } from '@/lib/errors';
import { TASK_STATUS_LABELS, TASK_STATUSES } from '@/lib/projects/schedule';

type Task = TaskRow & { href: string };

function AddTask({
  milestoneId,
  create,
}: {
  milestoneId: string | null;
  create: (input: unknown) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [pending, start] = useTransition();
  return (
    <form
      className="flex gap-2 p-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        start(async () => {
          const r = await create({ title, milestone_id: milestoneId });
          if (r.ok) {
            setTitle('');
            router.refresh();
          } else toast.error(r.error.message);
        });
      }}
    >
      <Input
        aria-label="New task title"
        placeholder="Add a task"
        value={title}
        maxLength={300}
        onChange={(e) => {
          setTitle(e.target.value);
        }}
      />
      <Button type="submit" size="sm" loading={pending}>
        <Plus aria-hidden /> Add
      </Button>
    </form>
  );
}

function TaskLine({
  task,
  members,
  update,
}: {
  task: Task;
  members: SelectOption[];
  update: (id: string, patch: unknown) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [, start] = useTransition();
  const patch = (p: Record<string, unknown>) => {
    start(async () => {
      const r = await update(task.id, p);
      if (r.ok) router.refresh();
      else toast.error(r.error.message);
    });
  };
  return (
    <li className="grid gap-2 p-2 md:grid-cols-[1fr_10rem_11rem_10rem] md:items-center">
      <Link
        href={task.href}
        className={task.status === 'done' ? 'text-fg-muted line-through' : undefined}
      >
        {task.title}
        {task.visibility === 'client' ? (
          <span className="ml-2 text-xs text-fg-muted">Client can see</span>
        ) : null}
      </Link>
      <Select
        aria-label={`Status of ${task.title}`}
        value={task.status}
        options={TASK_STATUSES.map((s) => ({ value: s, label: TASK_STATUS_LABELS[s] }))}
        onValueChange={(status) => {
          patch({ status });
        }}
      />
      <Select
        aria-label={`Owner of ${task.title}`}
        value={task.assigneeId ?? 'none'}
        options={[{ value: 'none', label: 'No owner' }, ...members]}
        onValueChange={(v) => {
          patch({ assignee_id: v === 'none' ? null : v });
        }}
      />
      <DatePicker
        aria-label={`Due date of ${task.title}`}
        defaultValue={task.dueDate ?? ''}
        title={task.dueDate ? formatDueDate(task.dueDate) : undefined}
        onBlur={(e) => {
          if (e.target.value !== (task.dueDate ?? '')) patch({ due_date: e.target.value });
        }}
      />
    </li>
  );
}

export function ListView({
  milestones,
  tasks,
  members,
  createTask,
  addMilestone,
  updateTask,
}: {
  milestones: MilestoneRow[];
  tasks: Task[];
  members: SelectOption[];
  createTask: (input: unknown) => Promise<ActionResult<null>>;
  addMilestone: (input: unknown) => Promise<ActionResult<null>>;
  updateTask: (id: string, patch: unknown) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [milestone, setMilestone] = useState('');
  const [pending, start] = useTransition();
  const groups: { id: string | null; title: string; due: string | null }[] = [
    ...milestones.map((m) => ({ id: m.id, title: m.title, due: m.dueDate })),
    { id: null, title: milestones.length ? 'Other tasks' : 'Tasks', due: null },
  ];
  return (
    <div className="flex flex-col gap-6">
      {groups.map((g) => {
        const rows = tasks.filter((t) => t.milestoneId === g.id);
        if (g.id === null && milestones.length && rows.length === 0) return null;
        const done = rows.filter((t) => t.status === 'done').length;
        return (
          <section key={g.id ?? 'none'} aria-label={g.title} className="flex flex-col gap-1">
            <h2 className="flex flex-wrap items-baseline gap-2 text-lg font-semibold">
              {g.title}
              <span className="num text-sm font-normal text-fg-muted">
                {done}/{rows.length}
                {g.due ? ` · due ${formatDueDate(g.due)}` : ''}
              </span>
            </h2>
            <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-raised">
              {rows.map((t) => (
                <TaskLine key={t.id} task={t} members={members} update={updateTask} />
              ))}
              <li>
                <AddTask milestoneId={g.id} create={createTask} />
              </li>
            </ul>
          </section>
        );
      })}
      <form
        className="flex max-w-md gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!milestone.trim()) return;
          start(async () => {
            const r = await addMilestone({ title: milestone });
            if (r.ok) {
              setMilestone('');
              router.refresh();
            } else toast.error(r.error.message);
          });
        }}
      >
        <Input
          aria-label="New milestone title"
          placeholder="Add a milestone"
          value={milestone}
          maxLength={300}
          onChange={(e) => {
            setMilestone(e.target.value);
          }}
        />
        <Button type="submit" loading={pending}>
          Add milestone
        </Button>
      </form>
    </div>
  );
}
