import { describe, expect, it } from 'vitest';
import { dueGroup, projectTemplateBodySchema, scheduleTemplate } from './schedule';

describe('scheduleTemplate', () => {
  it('puts due dates relative to the start date', () => {
    const body = projectTemplateBodySchema.parse({
      milestones: [
        { title: 'Audit', offset_days: 14, tasks: [{ title: 'Crawl', offset_days: 3 }] },
        { title: 'Launch', offset_days: 40, tasks: [{ title: 'Go live', offset_days: 45 }] },
      ],
    });
    expect(scheduleTemplate(body, '2027-03-01')).toEqual({
      milestones: [
        { title: 'Audit', due: '2027-03-15', tasks: [{ title: 'Crawl', due: '2027-03-04' }] },
        { title: 'Launch', due: '2027-04-10', tasks: [{ title: 'Go live', due: '2027-04-15' }] },
      ],
      end: '2027-04-15',
    });
  });
  it('crosses month and leap-day boundaries in calendar days', () => {
    const body = projectTemplateBodySchema.parse({ milestones: [{ title: 'M', offset_days: 1 }] });
    expect(scheduleTemplate(body, '2028-02-28').milestones[0]?.due).toBe('2028-02-29');
  });
  it('rejects negative offsets and empty titles', () => {
    expect(
      projectTemplateBodySchema.safeParse({ milestones: [{ title: 'M', offset_days: -1 }] })
        .success,
    ).toBe(false);
    expect(
      projectTemplateBodySchema.safeParse({ milestones: [{ title: ' ', offset_days: 1 }] }).success,
    ).toBe(false);
  });
});

describe('dueGroup', () => {
  const now = new Date('2027-01-10T03:00:00Z'); // still 9 Jan in New York
  it('groups by the workspace day', () => {
    expect(dueGroup('2027-01-08', 'America/New_York', now)).toBe('overdue');
    expect(dueGroup('2027-01-09', 'America/New_York', now)).toBe('today');
    expect(dueGroup('2027-01-09', 'UTC', now)).toBe('overdue');
    expect(dueGroup('2027-01-16', 'America/New_York', now)).toBe('this_week');
    expect(dueGroup('2027-01-17', 'America/New_York', now)).toBe('later');
    expect(dueGroup(null, 'UTC', now)).toBe('no_date');
  });
});
