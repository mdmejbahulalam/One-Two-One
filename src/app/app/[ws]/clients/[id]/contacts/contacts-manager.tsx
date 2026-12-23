'use client';

import { Contact, MoreHorizontal, Send } from 'lucide-react';
import { useActionState, useState, useTransition } from 'react';
import { FormMessage, SubmitButton, fieldErrors } from '@/components/forms/form-status';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RelativeTime } from '@/components/ui/relative-time';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import type { FormState } from '@/lib/actions';
import type { ActionResult } from '@/lib/errors';

export interface ContactRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  title: string | null;
  isBilling: boolean;
  portal: { invitedAt: string | null; lastSeenAt: string | null } | null;
}

type Result = Promise<ActionResult<unknown>>;

interface Props {
  timeZone: string;
  decisionMakerId: string | null;
  forms: { id: string; name: string }[];
  contacts: ContactRow[];
  actions: {
    save: (contactId: string | null, prev: FormState, fd: FormData) => Promise<FormState>;
    remove: (contactId: string) => Result;
    makeDecisionMaker: (contactId: string) => Result;
    sendIntake: (contactId: string, formId: string) => Result;
  };
}

function ContactDialog({
  open,
  onOpenChange,
  contact,
  save,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact: ContactRow | null;
  save: Props['actions']['save'];
}) {
  const [state, action] = useActionState(async (prev: FormState, fd: FormData) => {
    const r = await save(contact?.id ?? null, prev, fd);
    if (r?.ok) {
      toast.success(contact ? 'Contact saved.' : 'Contact added.');
      onOpenChange(false);
    }
    return r;
  }, null);
  const errors = (f: string) => fieldErrors(state, f);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={contact ? 'Edit contact' : 'Add contact'}>
        <form action={action} className="flex flex-col gap-4" noValidate>
          <FormMessage state={state} />
          <Field label="Full name" errors={errors('full_name')}>
            <Input
              name="full_name"
              required
              maxLength={200}
              defaultValue={contact?.name}
              autoComplete="off"
            />
          </Field>
          <Field label="Email" hint="Used for portal access" errors={errors('email')}>
            <Input
              name="email"
              type="email"
              maxLength={320}
              defaultValue={contact?.email ?? ''}
              autoComplete="off"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone" errors={errors('phone')}>
              <Input
                name="phone"
                type="tel"
                maxLength={50}
                defaultValue={contact?.phone ?? ''}
                autoComplete="off"
              />
            </Field>
            <Field label="Job title" errors={errors('title')}>
              <Input
                name="title"
                maxLength={120}
                defaultValue={contact?.title ?? ''}
                autoComplete="off"
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-base">
            <Checkbox name="is_billing" value="on" defaultChecked={contact?.isBilling ?? false} />
            Receives invoices and payment reminders
          </label>
          <DialogFooter>
            <SubmitButton>{contact ? 'Save contact' : 'Add contact'}</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SendIntakeDialog({
  contact,
  forms,
  onClose,
  send,
}: {
  contact: ContactRow;
  forms: { id: string; name: string }[];
  onClose: () => void;
  send: Props['actions']['sendIntake'];
}) {
  const [formId, setFormId] = useState(forms[0]?.id ?? '');
  const [pending, start] = useTransition();
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent
        title={`Send intake to ${contact.name}`}
        description={`They get an email at ${contact.email ?? ''} with a one-time link to your client portal.`}
      >
        {forms.length === 0 ? (
          <p className="text-base text-fg-secondary">
            Create an intake form under Onboarding first.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            <Field label="Form">
              <Select
                value={formId}
                onValueChange={setFormId}
                options={forms.map((f) => ({ value: f.id, label: f.name }))}
              />
            </Field>
            <DialogFooter>
              <Button
                variant="primary"
                loading={pending}
                disabled={!formId}
                onClick={() => {
                  start(async () => {
                    const r = await send(contact.id, formId);
                    if (r.ok) {
                      toast.success(`Intake sent to ${contact.name}.`);
                      onClose();
                    } else toast.error(r.error.message);
                  });
                }}
              >
                <Send aria-hidden /> Send intake
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ContactsManager({ timeZone, decisionMakerId, forms, contacts, actions }: Props) {
  const [editing, setEditing] = useState<ContactRow | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [removing, setRemoving] = useState<ContactRow | null>(null);
  const [sending, setSending] = useState<ContactRow | null>(null);
  const [pending, start] = useTransition();

  function run(p: Result, success: string) {
    start(async () => {
      const r = await p;
      if (r.ok) toast.success(success);
      else toast.error(r.error.message);
    });
  }

  return (
    <section aria-labelledby="contacts-heading" className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 id="contacts-heading" className="text-lg font-semibold">
          Contacts
        </h2>
        <Button
          variant="primary"
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          Add contact
        </Button>
      </div>
      {contacts.length === 0 ? (
        <EmptyState
          icon={Contact}
          title="No contacts yet"
          description="Add the people you work with at this client. The first one becomes the decision maker."
        />
      ) : (
        <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
          {contacts.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="flex flex-wrap items-center gap-2 font-medium">
                  {c.name}
                  {c.id === decisionMakerId ? <Badge tone="info">Decision maker</Badge> : null}
                  {c.portal ? <Badge tone="success">Portal access</Badge> : null}
                  {c.isBilling ? <Badge tone="neutral">Billing</Badge> : null}
                </span>
                <span className="text-sm text-fg-secondary">
                  {[c.title, c.email, c.phone].filter(Boolean).join(' · ') || 'No details'}
                </span>
                {c.portal?.invitedAt ? (
                  <span className="text-sm text-fg-muted">
                    Invited <RelativeTime value={c.portal.invitedAt} timeZone={timeZone} />
                  </span>
                ) : null}
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={!c.email || pending}
                onClick={() => {
                  setSending(c);
                }}
              >
                <Send aria-hidden /> Send intake
                <span className="sr-only"> to {c.name}</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="ghost">
                    <MoreHorizontal aria-hidden />
                    <span className="sr-only">More for {c.name}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onSelect={() => {
                      setEditing(c);
                      setDialogOpen(true);
                    }}
                  >
                    Edit
                  </DropdownMenuItem>
                  {c.id !== decisionMakerId ? (
                    <DropdownMenuItem
                      onSelect={() => {
                        run(
                          actions.makeDecisionMaker(c.id),
                          `${c.name} is now the decision maker.`,
                        );
                      }}
                    >
                      Make decision maker
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem
                    className="text-danger"
                    onSelect={() => {
                      setRemoving(c);
                    }}
                  >
                    Remove
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
        </ul>
      )}
      {dialogOpen ? (
        <ContactDialog
          key={editing?.id ?? 'new'}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          contact={editing}
          save={actions.save}
        />
      ) : null}
      {sending ? (
        <SendIntakeDialog
          contact={sending}
          forms={forms}
          send={actions.sendIntake}
          onClose={() => {
            setSending(null);
          }}
        />
      ) : null}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => {
          if (!o) setRemoving(null);
        }}
        title={`Remove ${removing?.name ?? 'contact'}?`}
        description="They lose portal access. Past messages and files stay."
        confirmLabel="Remove contact"
        destructive
        pending={pending}
        onConfirm={() => {
          if (removing) run(actions.remove(removing.id), 'Contact removed.');
          setRemoving(null);
        }}
      />
    </section>
  );
}
