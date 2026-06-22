'use client';

import { TMC_ALL_MOVEMENTS, TMC_TABLE_HEADERS, MOVEMENT_LABELS } from '@/lib/utils';
import { Pencil } from 'lucide-react';

export type MovementCountRow = {
  id: string;
  movement: string;
  aiCount: number;
  finalCount: number;
  confidence: number | null;
};

type Props = {
  intervalLabel: string;
  movementCounts: MovementCountRow[];
  flagged?: boolean;
  editingId?: string | null;
  onEdit: (row: MovementCountRow) => void;
  readOnly?: boolean;
};

export function IntervalCorrectionTable({
  intervalLabel,
  movementCounts,
  flagged,
  editingId,
  onEdit,
  readOnly,
}: Props) {
  const byMovement = new Map(movementCounts.map((mc) => [mc.movement, mc]));
  const vehicleMovements = TMC_ALL_MOVEMENTS.filter((m) => !['PED_CROSSING', 'BIKE_CROSSING', 'U_TURN'].includes(m));
  const activeMovements = ['PED_CROSSING', 'BIKE_CROSSING', 'U_TURN'] as const;

  const total = movementCounts.reduce((s, mc) => s + mc.finalCount, 0);
  const changed = movementCounts.filter((mc) => mc.aiCount !== mc.finalCount).length;

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50 border-b border-slate-200">
        <div>
          <p className="font-medium text-slate-900">{intervalLabel}</p>
          <p className="text-xs text-slate-500">
            {total} vehicles + active modes · {changed > 0 ? `${changed} manually adjusted` : 'AI counts unchanged'}
          </p>
        </div>
        {flagged && (
          <span className="text-xs font-medium text-amber-800 bg-amber-100 px-2 py-1 rounded">Needs review</span>
        )}
      </div>

      <div className="overflow-x-auto p-3">
        <p className="text-xs text-slate-500 mb-2">Vehicle movements — click a count to edit</p>
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="text-xs text-slate-500">
              {vehicleMovements.map((m) => (
                <th key={m} className="p-1.5 font-medium text-center" title={MOVEMENT_LABELS[m]}>
                  {TMC_TABLE_HEADERS[m]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {vehicleMovements.map((m) => {
                const mc = byMovement.get(m);
                const changedCell = mc && mc.aiCount !== mc.finalCount;
                const isEditing = mc && editingId === mc.id;
                return (
                  <td key={m} className="p-1 text-center">
                    {mc ? (
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => onEdit(mc)}
                        className={`group min-w-[2.75rem] rounded-md px-1.5 py-1 text-sm font-medium transition-colors ${
                          readOnly
                            ? 'text-slate-700 cursor-default'
                            : isEditing
                              ? 'ring-2 ring-primary-500 bg-primary-50 text-primary-900'
                              : changedCell
                                ? 'bg-blue-100 text-blue-900 hover:bg-blue-200'
                                : 'hover:bg-primary-50 hover:text-primary-900 text-slate-800'
                        }`}
                        title={readOnly ? undefined : `Edit ${MOVEMENT_LABELS[m]}`}
                      >
                        {mc.finalCount}
                        {!readOnly && (
                          <Pencil className="inline h-3 w-3 ml-0.5 opacity-0 group-hover:opacity-60" />
                        )}
                      </button>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>

        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          {activeMovements.map((m) => {
            const mc = byMovement.get(m);
            if (!mc) return null;
            const label = m === 'PED_CROSSING' ? 'Ped' : m === 'BIKE_CROSSING' ? 'Bike' : 'U-turn';
            const isEditing = editingId === mc.id;
            return (
              <button
                key={m}
                type="button"
                disabled={readOnly}
                onClick={() => onEdit(mc)}
                className={`rounded-lg border px-3 py-1.5 ${
                  readOnly
                    ? 'border-slate-200'
                    : isEditing
                      ? 'border-primary-400 bg-primary-50 ring-2 ring-primary-500'
                      : 'border-slate-200 hover:border-primary-300 hover:bg-slate-50'
                }`}
              >
                <span className="text-xs text-slate-500">{label}</span>
                <span className="ml-2 font-semibold">{mc.finalCount}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
