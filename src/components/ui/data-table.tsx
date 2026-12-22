'use client';

import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
  type RowSelectionState,
  type Updater,
  type ColumnVisibilityState,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, Search } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { Checkbox } from './checkbox';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from './dropdown-menu';
import { Input } from './input';

/** Features every DataTable registers (stable, module scope as TanStack Table v9 requires). */
export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
  globalFilteringFeature,
  columnVisibilityFeature,
  rowSelectionFeature,
  sortedRowModel: createSortedRowModel(),
  filteredRowModel: createFilteredRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    text: sortFn_text,
    basic: sortFn_basic,
    datetime: sortFn_datetime,
  },
  filterFns: { includesString: filterFn_includesString },
});

type Features = typeof dataTableFeatures;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- column value types vary per column
export type DataTableColumn<T extends RowData> = ColumnDef<Features, T, any>;
export const dataTableColumnHelper = <T extends RowData>() => createColumnHelper<Features, T>();

interface DataTableProps<T extends RowData> {
  columns: DataTableColumn<T>[];
  data: T[];
  getRowId: (row: T) => string;
  /** Accessible name for the table. */
  label: string;
  searchPlaceholder?: string;
  selectable?: boolean;
  onSelectionChange?: (ids: string[]) => void;
  /** Rendered above the table when rows are selected (bulk actions). */
  bulkActions?: (ids: string[], clearSelection: () => void) => ReactNode;
  /** Persist column visibility in this browser under this key. */
  storageKey?: string;
  /** Extra controls in the toolbar (for example server-side filters). */
  toolbar?: ReactNode;
  /** Hide the client-side filter box (when the page searches on the server). */
  hideFilter?: boolean;
  empty?: ReactNode;
  /** Height of the scroll area; rows beyond it are virtualised. */
  maxHeight?: number;
  rowHeight?: number;
}

const VISIBILITY_EVENT = 'datatable-visibility';
const EMPTY = '{}';

function subscribeVisibility(callback: () => void): () => void {
  window.addEventListener(VISIBILITY_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(VISIBILITY_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

function parseVisibility(raw: string): ColumnVisibilityState {
  try {
    const value: unknown = JSON.parse(raw);
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return Object.fromEntries(
        Object.entries(value).filter((e): e is [string, boolean] => typeof e[1] === 'boolean'),
      );
    }
  } catch {
    // Corrupt value: fall back to defaults.
  }
  return {};
}

/**
 * Client-side table: sort, global filter, column visibility, row selection, sticky
 * header and virtualised rows (for long lists). Server-paginated lists come later.
 */
export function DataTable<T extends RowData>({
  columns,
  data,
  getRowId,
  label,
  searchPlaceholder = 'Filter…',
  selectable,
  onSelectionChange,
  bulkActions,
  empty,
  maxHeight = 560,
  rowHeight = 44,
  storageKey,
  toolbar,
  hideFilter,
}: DataTableProps<T>) {
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [localVisibility, setLocalVisibility] = useState<ColumnVisibilityState>({});
  const storedRaw = useSyncExternalStore(
    subscribeVisibility,
    () => (storageKey ? (window.localStorage.getItem(storageKey) ?? EMPTY) : EMPTY),
    () => EMPTY,
  );
  const columnVisibility = storageKey ? parseVisibility(storedRaw) : localVisibility;
  function onColumnVisibilityChange(updater: Updater<ColumnVisibilityState>) {
    const next = typeof updater === 'function' ? updater(columnVisibility) : updater;
    if (storageKey) {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      window.dispatchEvent(new Event(VISIBILITY_EVENT));
    } else {
      setLocalVisibility(next);
    }
  }
  const [selectColumn] = useState<DataTableColumn<T>>(() => ({
    id: '_select',
    enableSorting: false,
    enableHiding: false,
    header: ({ table }) => (
      <Checkbox
        aria-label="Select all rows"
        checked={
          table.getIsAllRowsSelected()
            ? true
            : table.getIsSomeRowsSelected()
              ? 'indeterminate'
              : false
        }
        onCheckedChange={(v) => {
          table.toggleAllRowsSelected(v === true);
        }}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        aria-label="Select row"
        checked={row.getIsSelected()}
        onCheckedChange={(v) => {
          row.toggleSelected(v === true);
        }}
      />
    ),
  }));
  const [allColumns, setAllColumns] = useState(() =>
    selectable ? [selectColumn, ...columns] : columns,
  );
  useEffect(() => {
    setAllColumns(selectable ? [selectColumn, ...columns] : columns);
  }, [columns, selectable, selectColumn]);

  const table = useTable({
    features: dataTableFeatures,
    columns: allColumns,
    data,
    getRowId,
    state: { rowSelection, columnVisibility },
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange,
    globalFilterFn: 'includesString',
    getColumnCanGlobalFilter: (column) => column.id !== '_select',
  });

  useEffect(() => {
    onSelectionChange?.(Object.keys(rowSelection).filter((k) => rowSelection[k]));
  }, [rowSelection, onSelectionChange]);

  const rows = table.getRowModel().rows;
  const scrollRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual is not compiler-safe; this component is left un-memoised by the React Compiler.
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: 10,
  });
  const items = virtualizer.getVirtualItems();
  const padTop = items[0]?.start ?? 0;
  const padBottom = items.length
    ? virtualizer.getTotalSize() - (items[items.length - 1]?.end ?? 0)
    : 0;
  const selectedIds = Object.keys(rowSelection).filter((k) => rowSelection[k]);
  const visibleCount = table.getVisibleLeafColumns().length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {hideFilter ? null : (
          <div className="relative w-full max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-muted"
              aria-hidden
            />
            <Input
              aria-label={`Filter ${label}`}
              placeholder={searchPlaceholder}
              className="pl-8"
              value={(table.state.globalFilter as string | undefined) ?? ''}
              onChange={(e) => {
                table.setGlobalFilter(e.target.value);
              }}
            />
          </div>
        )}
        {toolbar}
        {selectedIds.length > 0 && bulkActions ? (
          <div className="flex items-center gap-2" role="toolbar" aria-label="Bulk actions">
            <span className="text-sm text-fg-secondary">{selectedIds.length} selected</span>
            {bulkActions(selectedIds, () => {
              setRowSelection({});
            })}
          </div>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="ml-auto">
              <Columns3 aria-hidden /> Columns
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Show columns</DropdownMenuLabel>
            {table
              .getAllLeafColumns()
              .filter((c) => c.getCanHide())
              .map((c) => (
                <DropdownMenuCheckboxItem
                  key={c.id}
                  checked={c.getIsVisible()}
                  onCheckedChange={(v) => {
                    c.toggleVisibility(v);
                  }}
                  onSelect={(e) => {
                    e.preventDefault();
                  }}
                >
                  {typeof c.columnDef.header === 'string' ? c.columnDef.header : c.id}
                </DropdownMenuCheckboxItem>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div
        ref={scrollRef}
        className="overflow-auto rounded-lg border border-border-subtle bg-raised"
        style={{ maxHeight }}
      >
        <table
          className="w-full border-collapse text-base"
          aria-label={label}
          aria-rowcount={rows.length + 1}
        >
          <thead className="sticky top-0 z-10 bg-raised shadow-[0_1px_0_var(--border-subtle)]">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  const canSort = header.column.getCanSort();
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={
                        sorted === 'asc'
                          ? 'ascending'
                          : sorted === 'desc'
                            ? 'descending'
                            : canSort
                              ? 'none'
                              : undefined
                      }
                      className={cn(
                        'h-10 px-3 text-left text-sm font-medium whitespace-nowrap text-fg-secondary',
                        header.column.id === '_select' && 'w-10',
                      )}
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="-mx-1 inline-flex items-center gap-1 rounded-sm px-1 hover:text-fg"
                        >
                          <table.FlexRender header={header} />
                          {sorted === 'asc' ? (
                            <ArrowUp className="size-3.5" aria-hidden />
                          ) : sorted === 'desc' ? (
                            <ArrowDown className="size-3.5" aria-hidden />
                          ) : (
                            <ArrowUpDown className="size-3.5 opacity-50" aria-hidden />
                          )}
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={visibleCount} className="p-6 text-center text-fg-muted">
                  {empty ?? 'No rows match.'}
                </td>
              </tr>
            ) : (
              <>
                {padTop > 0 ? <tr aria-hidden style={{ height: padTop }} /> : null}
                {items.map((item) => {
                  const row = rows[item.index];
                  if (!row) return null;
                  return (
                    <tr
                      key={row.id}
                      aria-rowindex={item.index + 2}
                      aria-selected={selectable ? row.getIsSelected() : undefined}
                      className="border-t border-border-subtle hover:bg-hover aria-selected:bg-selected"
                      style={{ height: rowHeight }}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-3 text-fg">
                          <table.FlexRender cell={cell} />
                        </td>
                      ))}
                    </tr>
                  );
                })}
                {padBottom > 0 ? <tr aria-hidden style={{ height: padBottom }} /> : null}
              </>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
