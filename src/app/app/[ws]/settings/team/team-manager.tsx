'use client';

import { MoreHorizontal } from 'lucide-react';
import { useActionState, useMemo, useState, useTransition } from 'react';
import { FormMessage, SubmitButton, fieldErrors } from '@/components/forms/form-status';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, dataTableColumnHelper } from '@/components/ui/data-table';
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
import { toast } from '@/components/ui/toast';
import type { FormState } from '@/lib/actions';
import { canManageMember, ROLE_LABELS, type MemberRole } from '@/lib/auth/roles';
import type { ActionResult } from '@/lib/errors';

export interface MemberRow {
  userId: string;
  name: string;
  email: string;
  role: MemberRole;
  joinedAt: string;
}

export interface InvitationRow {
  id: string;
  email: string;
  role: MemberRole;
  expiresAt: string;
}

type Result = Promise<ActionResult<unknown>>;

interface Props {
  me: { userId: string; role: MemberRole };
  workspaceName: string;
  timeZone: string;
  members: MemberRow[];
  invitations: InvitationRow[];
  seats: { used: number; limit: number | null; planName: string };
  actions: {
    invite: (prev: FormState, fd: FormData) => Promise<FormState>;
    revoke: (invitationId: string) => Result;
    changeRole: (userId: string, role: string) => Result;
    remove: (userId: string, reassignTo: string | null) => Result;
    transfer: (newOwnerId: string) => Result;
  };
}

const ROLE_OPTIONS = [
  { value: 'member', label: 'Member' },
  { value: 'admin', label: 'Admin' },
];

const col = dataTableColumnHelper<MemberRow>();

function report(r: ActionResult<unknown>, success: string) {
  if (r.ok) toast.success(success);
  else toast.error(r.error.message);
}

export function TeamManager({
  me,
  workspaceName,
  timeZone,
  members,
  invitations,
  seats,
  actions,
}: Props) {
  const [inviteState, invite] = useActionState(actions.invite, null);
  const [pending, start] = useTransition();
  const [removing, setRemoving] = useState<MemberRow | null>(null);
  const [reassignTo, setReassignTo] = useState<string>('');
  const [transferring, setTransferring] = useState<MemberRow | null>(null);
  const full = seats.limit !== null && seats.used >= seats.limit;

  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: 'Name',
        cell: ({ row }) => (
          <span className="flex items-center gap-2">
            <Avatar name={row.original.name} size="sm" />
            <span className="flex flex-col">
              <span>
                {row.original.name}
                {row.original.userId === me.userId ? (
                  <span className="text-fg-muted"> (you)</span>
                ) : null}
              </span>
              <span className="text-sm text-fg-muted">{row.original.email}</span>
            </span>
          </span>
        ),
      }),
      col.accessor('role', {
        header: 'Role',
        cell: ({ row }) => {
          const m = row.original;
          if (m.userId === me.userId || !canManageMember(me.role, m.role))
            return (
              <Badge tone={m.role === 'owner' ? 'accent' : 'neutral'}>{ROLE_LABELS[m.role]}</Badge>
            );
          return (
            <Select
              // Starts with the visible value so speech users can say what they see (WCAG 2.5.3).
              aria-label={`${ROLE_LABELS[m.role]}, role for ${m.name}`}
              value={m.role}
              options={ROLE_OPTIONS}
              className="h-8 w-32"
              onValueChange={(role) => {
                start(async () => {
                  report(await actions.changeRole(m.userId, role), `${m.name} is now ${role}.`);
                });
              }}
            />
          );
        },
      }),
      col.accessor('joinedAt', {
        header: 'Joined',
        sortFn: 'datetime',
        cell: ({ getValue }) => <RelativeTime value={getValue()} timeZone={timeZone} />,
      }),
      col.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        enableHiding: false,
        cell: ({ row }) => {
          const m = row.original;
          const canRemove = m.userId !== me.userId && canManageMember(me.role, m.role);
          const canTransfer = me.role === 'owner' && m.userId !== me.userId;
          if (!canRemove && !canTransfer) return null;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${m.name}`}>
                  <MoreHorizontal aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canTransfer ? (
                  <DropdownMenuItem
                    onSelect={() => {
                      setTransferring(m);
                    }}
                  >
                    Make owner…
                  </DropdownMenuItem>
                ) : null}
                {canRemove ? (
                  <DropdownMenuItem
                    destructive
                    onSelect={() => {
                      setReassignTo('');
                      setRemoving(m);
                    }}
                  >
                    Remove from workspace…
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      }),
    ],
    [me, timeZone, actions],
  );

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="invite-heading" className="glass flex max-w-2xl flex-col gap-4 p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="invite-heading" className="text-md font-semibold text-fg">
            Invite a teammate
          </h2>
          <p className="text-sm text-fg-secondary">
            {seats.limit === null
              ? `${String(seats.used)} seats used`
              : `${String(seats.used)} of ${String(seats.limit)} seats used`}{' '}
            on the {seats.planName} plan
          </p>
        </div>
        {full ? (
          <p className="text-base text-warning">
            All seats on the {seats.planName} plan are taken, including pending invitations. Remove
            a member or withdraw an invitation to invite someone else.
          </p>
        ) : null}
        <form action={invite} className="flex flex-col gap-4" noValidate>
          <FormMessage state={inviteState} success="Invitation sent." />
          <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
            <Field label="Email" errors={fieldErrors(inviteState, 'email')}>
              <Input name="email" type="email" autoComplete="off" required disabled={full} />
            </Field>
            <Field label="Role" errors={fieldErrors(inviteState, 'role')}>
              <Select name="role" defaultValue="member" options={ROLE_OPTIONS} disabled={full} />
            </Field>
          </div>
          <SubmitButton className="self-start" disabled={full}>
            Send invitation
          </SubmitButton>
        </form>
      </section>

      <section aria-labelledby="members-heading" className="flex flex-col gap-3">
        <h2 id="members-heading" className="text-md font-semibold text-fg">
          Members
        </h2>
        <DataTable
          label="Members"
          columns={columns}
          data={members}
          getRowId={(m) => m.userId}
          searchPlaceholder="Filter members…"
        />
      </section>

      {invitations.length > 0 ? (
        <section aria-labelledby="pending-heading" className="flex flex-col gap-3">
          <h2 id="pending-heading" className="text-md font-semibold text-fg">
            Pending invitations
          </h2>
          <ul className="flex flex-col divide-y divide-border-subtle rounded-lg border border-border-subtle bg-raised">
            {invitations.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="flex-1 text-base text-fg">{i.email}</span>
                <Badge>{ROLE_LABELS[i.role]}</Badge>
                <span className="text-sm text-fg-muted">
                  expires <RelativeTime value={i.expiresAt} timeZone={timeZone} />
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() => {
                    start(async () => {
                      report(await actions.revoke(i.id), 'Invitation withdrawn.');
                    });
                  }}
                >
                  Withdraw
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title={`Remove ${removing?.name ?? ''}?`}
        description="They lose access to this workspace straight away. Their clients and tasks can be handed to someone else."
        confirmLabel="Remove"
        destructive
        pending={pending}
        onConfirm={() => {
          const target = removing;
          if (!target) return;
          start(async () => {
            const r = await actions.remove(target.userId, reassignTo || null);
            report(r, `${target.name} was removed.`);
            if (r.ok) setRemoving(null);
          });
        }}
      >
        <Field
          label="Hand their clients and tasks to"
          hint="Required if they are assigned to clients or tasks."
        >
          <Select
            value={reassignTo}
            onValueChange={setReassignTo}
            placeholder="Choose a teammate"
            options={members
              .filter((m) => m.userId !== removing?.userId)
              .map((m) => ({ value: m.userId, label: m.name }))}
          />
        </Field>
      </ConfirmDialog>

      <ConfirmDialog
        open={transferring !== null}
        onOpenChange={(open) => {
          if (!open) setTransferring(null);
        }}
        title={`Make ${transferring?.name ?? ''} the owner?`}
        description="You will become an admin. Only the owner can manage billing, delete the workspace or transfer ownership."
        confirmLabel="Transfer ownership"
        confirmText={workspaceName}
        destructive
        pending={pending}
        onConfirm={() => {
          const target = transferring;
          if (!target) return;
          start(async () => {
            const r = await actions.transfer(target.userId);
            report(r, `${target.name} now owns ${workspaceName}.`);
            if (r.ok) setTransferring(null);
          });
        }}
      />
    </div>
  );
}
