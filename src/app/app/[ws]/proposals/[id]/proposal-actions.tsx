'use client';

import { Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Select, type SelectOption } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/errors';
import type { ProposalStatus } from '@/lib/validation/sales';

export function ProposalActions({
  status,
  isAdmin,
  contacts,
  send,
  setStatus,
  remove,
}: {
  status: ProposalStatus;
  isAdmin: boolean;
  contacts: SelectOption[];
  send: (contactId: string) => Promise<ActionResult<null>>;
  setStatus: (status: string) => Promise<ActionResult<null>>;
  remove: () => Promise<ActionResult<never>>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [contact, setContact] = useState(contacts[0]?.value ?? '');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run(fn: () => Promise<ActionResult<unknown>>, success: string) {
    start(async () => {
      const r = await fn();
      if (r.ok) {
        toast.success(success);
        router.refresh();
      } else toast.error(r.error.message);
    });
  }

  const canSend = isAdmin && (status === 'draft' || status === 'sent' || status === 'viewed');
  return (
    <div className="flex flex-wrap gap-2">
      {canSend ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="primary">
              <Send aria-hidden /> {status === 'draft' ? 'Send to client' : 'Send again'}
            </Button>
          </DialogTrigger>
          <DialogContent
            title="Send proposal"
            description="The contact gets an email with a one-time link to review and accept it in their portal."
          >
            {contacts.length ? (
              <form
                className="flex flex-col gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  setError(null);
                  start(async () => {
                    const r = await send(contact);
                    if (r.ok) {
                      toast.success('Proposal sent.');
                      setOpen(false);
                      router.refresh();
                    } else setError(r.error.message);
                  });
                }}
              >
                {error ? (
                  <p role="alert" className="text-base text-danger">
                    {error}
                  </p>
                ) : null}
                <Field label="Send to">
                  <Select options={contacts} value={contact} onValueChange={setContact} />
                </Field>
                <DialogFooter>
                  <Button type="submit" variant="primary" loading={pending}>
                    Send proposal
                  </Button>
                </DialogFooter>
              </form>
            ) : (
              <p className="text-base">
                Add a contact with an email address on the client&apos;s Contacts tab first.
              </p>
            )}
          </DialogContent>
        </Dialog>
      ) : null}
      {isAdmin && (status === 'sent' || status === 'viewed') ? (
        <>
          <Button
            loading={pending}
            onClick={() => {
              run(() => setStatus('draft'), 'Moved back to draft.');
            }}
          >
            Move back to draft
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              run(() => setStatus('declined'), 'Marked as declined.');
            }}
          >
            Mark declined
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              run(() => setStatus('expired'), 'Marked as expired.');
            }}
          >
            Mark expired
          </Button>
        </>
      ) : null}
      {isAdmin && (status === 'declined' || status === 'expired') ? (
        <Button
          onClick={() => {
            run(() => setStatus('draft'), 'Moved back to draft.');
          }}
        >
          Reopen as draft
        </Button>
      ) : null}
      {status === 'draft' ? (
        <>
          <Button
            variant="ghost"
            onClick={() => {
              setConfirmDelete(true);
            }}
          >
            Delete draft
          </Button>
          <ConfirmDialog
            open={confirmDelete}
            onOpenChange={setConfirmDelete}
            title="Delete this draft?"
            description="The proposal and its fee lines are deleted. This cannot be undone."
            confirmLabel="Delete draft"
            destructive
            pending={pending}
            onConfirm={() => {
              start(async () => {
                const r = await remove();
                if (!r.ok) toast.error(r.error.message);
              });
            }}
          />
        </>
      ) : null}
    </div>
  );
}
