import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';

export interface PlayerTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'center' | 'right';
  sortValue?: (row: T) => number | string;
  render: (row: T, index: number) => ReactNode;
  headerClassName?: string;
  cellClassName?: string;
}

interface PlayerDataTableProps<T> {
  rows: T[];
  rowKey: (row: T) => string;
  columns: Array<PlayerTableColumn<T>>;
  emptyMessage?: string;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string;
  renderMobileCard?: (row: T, index: number) => ReactNode;
  defaultSortKey?: string;
  defaultSortDir?: 'asc' | 'desc';
}

export function PlayerDataTable<T>({
  rows,
  rowKey,
  columns,
  emptyMessage = 'Nenhum jogador encontrado.',
  onRowClick,
  rowClassName,
  renderMobileCard,
  defaultSortKey,
  defaultSortDir = 'desc',
}: PlayerDataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(defaultSortKey ?? null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(defaultSortDir);

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    const getter = col.sortValue;
    return [...rows].sort((a, b) => {
      const va = getter(a);
      const vb = getter(b);
      let cmp = 0;
      if (typeof va === 'number' && typeof vb === 'number') {
        cmp = va - vb;
      } else {
        cmp = String(va).localeCompare(String(vb), 'pt-BR');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, columns, sortKey, sortDir]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  if (rows.length === 0) {
    return <p className="p-5 text-xs text-[#7f9688] text-center">{emptyMessage}</p>;
  }

  const alignCls = (align?: 'left' | 'center' | 'right') =>
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';

  return (
    <>
      {renderMobileCard && (
        <div className="md:hidden divide-y divide-[#1d2b22]">
          {sortedRows.map((row, idx) => (
            <div key={rowKey(row)}>{renderMobileCard(row, idx)}</div>
          ))}
        </div>
      )}

      <div className={`${renderMobileCard ? 'hidden md:block ' : ''}overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#24362b] text-[11px] font-scoreboard uppercase text-[#7f9688] bg-[#0d1510]">
              {columns.map((col) => {
                const sortable = Boolean(col.sortValue);
                const active = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    className={`py-2 px-2.5 ${alignCls(col.align)} ${col.headerClassName ?? ''}`}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className={`inline-flex items-center gap-0.5 uppercase cursor-pointer hover:text-white transition-colors ${
                          active ? 'text-[#f5c542] font-bold' : ''
                        }`}
                      >
                        {col.header}
                        {active &&
                          (sortDir === 'desc' ? (
                            <ArrowDown className="w-3 h-3" />
                          ) : (
                            <ArrowUp className="w-3 h-3" />
                          ))}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1d2b22]">
            {sortedRows.map((row, idx) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`${onRowClick ? 'cursor-pointer ' : ''}${
                  rowClassName ? rowClassName(row) : 'hover:bg-[#16231b]'
                }`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`py-2 px-2.5 ${alignCls(col.align)} ${col.cellClassName ?? ''}`}
                  >
                    {col.render(row, idx)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
