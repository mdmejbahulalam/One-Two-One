import { z } from 'zod';
import { addDaysToDate, todayInTimeZone } from '@/lib/dates';

export const TASK_STATUSES = ['todo', 'in_progress', 'in_review', 'blocked', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  in_review: 'In review',
  blocked: 'Blocked',
  done: 'Done',
};
export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

const offset = z.coerce
  .number({ error: 'Enter a number of days' })
  .int('Use whole days')
  .min(0, 'Use 0 or more days')
  .max(3650, 'Use at most 3650 days');
const visibility = z.enum(['internal', 'client']);

export const templateTaskSchema = z.object({
  title: z.string().trim().min(1, 'Give the task a title').max(300),
  offset_days: offset,
  priority: z.enum(TASK_PRIORITIES).default('medium'),
  visibility: visibility.default('internal'),
});

export const templateMilestoneSchema = z.object({
  title: z.string().trim().min(1, 'Give the milestone a title').max(300),
  offset_days: offset,
  visibility: visibility.default('client'),
  tasks: z.array(templateTaskSchema).max(100, 'At most 100 tasks per milestone').default([]),
});

export const projectTemplateBodySchema = z
  .object({ milestones: z.array(templateMilestoneSchema).max(50, 'At most 50 milestones') })
  .refine((b) => b.milestones.reduce((n, m) => n + m.tasks.length, 0) <= 500, {
    error: 'A template can have at most 500 tasks',
  });
export type ProjectTemplateBody = z.infer<typeof projectTemplateBodySchema>;

export interface ScheduledMilestone {
  title: string;
  due: string;
  tasks: { title: string; due: string }[];
}

/**
 * Due dates from a template and a start date (mirrors app.instantiate_project):
 * milestone and task offsets are both days from the project start.
 */
export function scheduleTemplate(
  body: ProjectTemplateBody,
  start: string,
): {
  milestones: ScheduledMilestone[];
  end: string;
} {
  let end = start;
  const milestones = body.milestones.map((m) => {
    const due = addDaysToDate(start, m.offset_days);
    if (due > end) end = due;
    return {
      title: m.title,
      due,
      tasks: m.tasks.map((t) => {
        const taskDue = addDaysToDate(start, t.offset_days);
        if (taskDue > end) end = taskDue;
        return { title: t.title, due: taskDue };
      }),
    };
  });
  return { milestones, end };
}

export type DueGroup = 'overdue' | 'today' | 'this_week' | 'later' | 'no_date';
export const DUE_GROUP_LABELS: Record<DueGroup, string> = {
  overdue: 'Overdue',
  today: 'Today',
  this_week: 'This week',
  later: 'Later',
  no_date: 'No due date',
};

/** My Tasks grouping in the workspace timezone; "this week" = the next 7 days after today. */
export function dueGroup(due: string | null, timeZone: string, now: Date = new Date()): DueGroup {
  if (!due) return 'no_date';
  const today = todayInTimeZone(timeZone, now);
  if (due < today) return 'overdue';
  if (due === today) return 'today';
  if (due <= addDaysToDate(today, 7)) return 'this_week';
  return 'later';
}
