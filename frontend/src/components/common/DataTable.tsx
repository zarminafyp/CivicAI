import type { ReactNode } from 'react';
import { cn } from '@/utils';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  className?: string;
  render: (row: T) => ReactNode;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  emptyState?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  onRowClick,
  emptyState,
  compact = false,
  className,
}: DataTableProps<T>) {
  if (data.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border border-white/80 bg-white/84 shadow-[0_8px_28px_-6px_rgba(18,59,50,0.08)] ring-1 ring-[#123B32]/[0.07] backdrop-blur-md',
        className,
      )}
    >
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-[#123B32]/10 text-left text-sm">
          <thead className="bg-[#DFEAE0]/55 backdrop-blur-xs">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn(
                    compact ? 'px-2.5 py-2.5' : 'px-4 py-3',
                    'text-[11px] font-bold uppercase tracking-wider text-civic-sage whitespace-nowrap',
                    col.className,
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#123B32]/8 bg-white/75">
            {data.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  'transition-colors duration-150',
                  onRowClick && 'cursor-pointer hover:bg-[#DFEAE0]/45',
                )}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      compact ? 'px-2.5 py-2.5' : 'px-4 py-3',
                      'align-middle text-civic-text',
                      col.className,
                    )}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
