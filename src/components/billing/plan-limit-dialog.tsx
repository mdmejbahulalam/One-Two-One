'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { DEFAULT_MESSAGES } from '@/lib/errors';

const EVENT = 'one-two-one:plan-limit';

/** Opens the upgrade dialog (any form or toast that hit a PLAN_LIMIT error calls this). */
export function showPlanLimit() {
  window.dispatchEvent(new Event(EVENT));
}

/** True for an action error the plan-limit triggers raised. */
export function isPlanLimitMessage(message: string): boolean {
  return message === DEFAULT_MESSAGES.PLAN_LIMIT;
}

/**
 * Upgrade dialog, mounted once in the workspace shell. Owners go to Billing; other roles
 * are told to ask the owner (Billing is owner only). Downgrades never delete data.
 */
export function PlanLimitDialog({ slug, isOwner }: { slug: string; isOwner: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => {
      setOpen(true);
    };
    window.addEventListener(EVENT, show);
    return () => {
      window.removeEventListener(EVENT, show);
    };
  }, []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        title="You have reached your plan limit"
        description={
          isOwner
            ? 'Upgrade to add more clients, team members or files. Nothing you already have is affected.'
            : 'Ask the workspace owner to upgrade the plan to add more. Nothing you already have is affected.'
        }
      >
        <DialogFooter>
          <Button
            variant="secondary"
            onClick={() => {
              setOpen(false);
            }}
          >
            Close
          </Button>
          {isOwner ? (
            <Button asChild variant="primary">
              <Link
                href={`/app/${slug}/settings/billing`}
                onClick={() => {
                  setOpen(false);
                }}
              >
                See plans
              </Link>
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
