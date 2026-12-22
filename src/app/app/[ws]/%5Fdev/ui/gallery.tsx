'use client';

import { FolderOpen, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox, Switch } from '@/components/ui/checkbox';
import { Combobox } from '@/components/ui/combobox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, dataTableColumnHelper } from '@/components/ui/data-table';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTrigger,
  Sheet,
  SheetContent,
  SheetTrigger,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Field } from '@/components/ui/field';
import { FileDropzone } from '@/components/ui/file-dropzone';
import { Input, Textarea } from '@/components/ui/input';
import { KanbanBoard } from '@/components/ui/kanban-board';
import { Money } from '@/components/ui/money';
import { ProgressBar } from '@/components/ui/progress-bar';
import { RelativeTime } from '@/components/ui/relative-time';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { StatTile } from '@/components/ui/stat-tile';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Timeline } from '@/components/ui/timeline';
import { toast } from '@/components/ui/toast';
import { Tooltip, TooltipProvider } from '@/components/ui/tooltip';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="glass flex flex-col gap-4 p-6">
      <h2 className="text-md font-semibold text-fg">{title}</h2>
      <div className="flex flex-wrap items-start gap-4">{children}</div>
    </section>
  );
}

interface DemoRow {
  id: string;
  client: string;
  status: string;
  mrr: number;
}

const STATUSES = ['active', 'pending', 'paused', 'overdue'];
const ROWS: DemoRow[] = Array.from({ length: 500 }, (_, i) => ({
  id: `row-${String(i)}`,
  client: `Fictional Client ${String(i + 1).padStart(3, '0')}`,
  status: STATUSES[i % STATUSES.length] ?? 'active',
  mrr: ((i * 7919) % 500_000) + 50_000,
}));

const col = dataTableColumnHelper<DemoRow>();

const OPTIONS = ['Ada Park', 'Bo Chen', 'Cy Dorsey', 'Di Ekwueme'].map((n) => ({
  value: n.toLowerCase().replace(' ', '-'),
  label: n,
}));

export function Gallery({ timeZone, currency }: { timeZone: string; currency: string }) {
  const [combo, setCombo] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [cards, setCards] = useState([
    { id: 'c1', columnId: 'todo', title: 'Keyword research' },
    { id: 'c2', columnId: 'todo', title: 'Technical audit' },
    { id: 'c3', columnId: 'doing', title: 'Content brief' },
    { id: 'c4', columnId: 'done', title: 'Kick-off call' },
  ]);
  const columns = [
    col.accessor('client', { header: 'Client' }),
    col.accessor('status', {
      header: 'Status',
      cell: ({ getValue }) => <StatusBadge status={getValue()} />,
    }),
    col.accessor('mrr', {
      header: 'MRR',
      cell: ({ getValue }) => <Money amountMinor={getValue()} currency={currency} />,
    }),
  ];

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-xl font-semibold text-fg">UI gallery</h1>
          <p className="text-base text-fg-secondary">
            Every core component with fictional data. Development only.
          </p>
        </div>

        <Section title="Buttons">
          <Button variant="primary">Primary</Button>
          <Button>Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="primary" loading>
            Saving
          </Button>
          <Button disabled>Disabled</Button>
          <Tooltip content="Delete item">
            <Button variant="ghost" size="icon" aria-label="Delete item">
              <Trash2 aria-hidden />
            </Button>
          </Tooltip>
        </Section>

        <Section title="Form controls">
          <div className="grid w-full gap-4 md:grid-cols-2">
            <Field label="Input" hint="With a hint.">
              <Input placeholder="Type here" />
            </Field>
            <Field label="With error" errors={['This field is required.']}>
              <Input />
            </Field>
            <Field label="Textarea">
              <Textarea />
            </Field>
            <Field label="Select">
              <Select options={OPTIONS} placeholder="Choose one" />
            </Field>
            <Field label="Combobox">
              <Combobox options={OPTIONS} value={combo} onChange={setCombo} />
            </Field>
            <Field label="Date">
              <DatePicker />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-base text-fg">
            <Checkbox defaultChecked /> Checkbox
          </label>
          <label className="flex items-center gap-2 text-base text-fg">
            <Switch defaultChecked /> Switch
          </label>
        </Section>

        <Section title="Overlays">
          <Dialog>
            <DialogTrigger asChild>
              <Button>Open dialog</Button>
            </DialogTrigger>
            <DialogContent title="Dialog title" description="Supporting text for the dialog.">
              <DialogFooter>
                <Button variant="primary">OK</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Sheet>
            <SheetTrigger asChild>
              <Button>Open sheet</Button>
            </SheetTrigger>
            <SheetContent title="Sheet title" description="Side panel for create and edit forms.">
              <Field label="Name">
                <Input />
              </Field>
            </SheetContent>
          </Sheet>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button>Menu</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem>Edit</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive>Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            onClick={() => {
              toast.success('Saved.');
            }}
          >
            Show toast
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setConfirm(true);
            }}
          >
            Type-to-confirm
          </Button>
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title="Delete client?"
            description="This cannot be undone."
            confirmLabel="Delete"
            confirmText="Fictional Client"
            destructive
            onConfirm={() => {
              setConfirm(false);
            }}
          />
        </Section>

        <Section title="Display">
          <Badge>Neutral</Badge>
          <Badge tone="accent">Accent</Badge>
          {STATUSES.map((s) => (
            <StatusBadge key={s} status={s} />
          ))}
          <Avatar name="Ada Park" />
          <Money amountMinor={123450} currency={currency} />
          <RelativeTime value="2026-01-15T09:30:00.000Z" timeZone={timeZone} />
          <div className="w-48">
            <ProgressBar value={64} label="Onboarding progress" />
          </div>
          <div className="flex w-48 flex-col gap-2">
            <Skeleton className="h-4" />
            <Skeleton className="h-4 w-2/3" />
          </div>
          <StatTile label="Active clients" value="12" hint="+2 this month" className="w-48" />
        </Section>

        <Section title="Tabs and timeline">
          <Tabs defaultValue="a" className="w-full">
            <TabsList>
              <TabsTrigger value="a">Overview</TabsTrigger>
              <TabsTrigger value="b">Activity</TabsTrigger>
            </TabsList>
            <TabsContent value="a">
              <p className="text-base text-fg-secondary">Overview content.</p>
            </TabsContent>
            <TabsContent value="b">
              <Timeline
                items={[
                  { id: '1', title: 'Contract signed', meta: '2 days ago' },
                  {
                    id: '2',
                    title: 'Proposal sent',
                    meta: '5 days ago',
                    body: 'Monthly SEO retainer.',
                  },
                ]}
              />
            </TabsContent>
          </Tabs>
        </Section>

        <Section title="States">
          <EmptyState
            icon={FolderOpen}
            title="No files yet"
            description="Files you share with this client appear here."
            action={<Button variant="primary">Upload a file</Button>}
            className="w-full"
          />
          <ErrorState
            description="We could not load this list."
            action={<Button>Try again</Button>}
            className="w-full"
          />
        </Section>

        <Section title="File dropzone">
          <div className="w-full max-w-md">
            <FileDropzone
              maxBytes={1024 * 1024}
              onFiles={(f) => {
                toast(`${String(f.length)} file(s) chosen`);
              }}
              onReject={(m) => {
                toast.error(m);
              }}
            />
          </div>
        </Section>

        <Section title="DataTable (500 rows, virtualised)">
          <div className="w-full">
            <DataTable
              label="Demo clients"
              columns={columns}
              data={ROWS}
              getRowId={(r) => r.id}
              selectable
              bulkActions={(ids) => (
                <Button
                  size="sm"
                  onClick={() => {
                    toast(`${String(ids.length)} selected`);
                  }}
                >
                  Bulk action
                </Button>
              )}
              maxHeight={360}
            />
          </div>
        </Section>

        <Section title="Kanban board">
          <KanbanBoard
            columns={[
              { id: 'todo', title: 'To do' },
              { id: 'doing', title: 'In progress' },
              { id: 'done', title: 'Done' },
            ]}
            cards={cards}
            renderCard={(c) => c.title}
            cardLabel={(c) => c.title}
            onMove={(cardId, toColumnId, toIndex) => {
              setCards((prev) => {
                const card = prev.find((c) => c.id === cardId);
                if (!card) return prev;
                const rest = prev.filter((c) => c.id !== cardId);
                const moved = { ...card, columnId: toColumnId };
                const target = rest.filter((c) => c.columnId === toColumnId);
                const anchor = target[toIndex];
                const at = anchor ? rest.indexOf(anchor) : rest.length;
                return [...rest.slice(0, at), moved, ...rest.slice(at)];
              });
            }}
          />
        </Section>
      </div>
    </TooltipProvider>
  );
}
