/**
 * Onboarding progress (spec §11, Phase 3): completed required checklist items + submitted
 * intake forms + fulfilled file requests, over all of them. Optional checklist items and
 * cancelled file requests do not count.
 */
export interface ProgressInput {
  checklistItems: readonly { required: boolean; done_at: string | null }[];
  responses: readonly { status: 'draft' | 'submitted' }[];
  fileRequests: readonly { status: 'open' | 'fulfilled' | 'cancelled' }[];
}

export interface Progress {
  done: number;
  total: number;
  /** 0–100, rounded down so 100 means everything is done. */
  percent: number;
}

export function onboardingProgress(input: ProgressInput): Progress {
  const items = input.checklistItems.filter((i) => i.required);
  const requests = input.fileRequests.filter((r) => r.status !== 'cancelled');
  const total = items.length + input.responses.length + requests.length;
  const done =
    items.filter((i) => i.done_at !== null).length +
    input.responses.filter((r) => r.status === 'submitted').length +
    requests.filter((r) => r.status === 'fulfilled').length;
  return { done, total, percent: total === 0 ? 0 : Math.floor((done / total) * 100) };
}
