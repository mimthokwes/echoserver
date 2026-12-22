import { Plus } from 'lucide-react'
import type { PortMapping } from '../../types/app'
import { Button } from '../ui'

interface PortMappingEditorProps {
  ports: PortMapping[]
  onChange: (next: PortMapping[]) => void
  editable?: boolean
}

export function PortMappingEditor({
  ports,
  onChange,
  editable = true,
}: PortMappingEditorProps) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-medium text-slate-300">Ports</span>
        {editable && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              onChange([...ports, { host: '', container: '', protocol: 'TCP' }])
            }
          >
            <Plus className="h-3 w-3" /> Add
          </Button>
        )}
      </div>
      <div className="flex flex-col gap-2">
        {ports.map((p, i) => (
          <div
            key={i}
            className={`grid gap-1.5 md:gap-2 items-center ${
              editable
                ? 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_68px_22px]'
                : 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_68px]'
            }`}
          >
            <input
              placeholder="Host"
              disabled={!editable}
              value={p.host}
              onChange={(e) =>
                onChange(
                  ports.map((item, idx) =>
                    idx === i ? { ...item, host: e.target.value } : item,
                  ),
                )
              }
              className="min-w-0 w-full h-10 md:h-8 rounded-lg border border-[#24324a] bg-[#0b1120] px-2.5 text-xs text-slate-100 font-mono focus:border-[#2563eb] focus:outline-none disabled:opacity-60"
            />
            <input
              placeholder="Container"
              disabled={!editable}
              value={p.container}
              onChange={(e) =>
                onChange(
                  ports.map((item, idx) =>
                    idx === i ? { ...item, container: e.target.value } : item,
                  ),
                )
              }
              className="min-w-0 w-full h-10 md:h-8 rounded-lg border border-[#24324a] bg-[#0b1120] px-2.5 text-xs text-slate-100 font-mono focus:border-[#2563eb] focus:outline-none disabled:opacity-60"
            />
            <select
              disabled={!editable}
              value={p.protocol}
              onChange={(e) =>
                onChange(
                  ports.map((item, idx) =>
                    idx === i ? { ...item, protocol: e.target.value } : item,
                  ),
                )
              }
              className="min-w-0 w-full h-10 md:h-8 rounded-lg border border-[#24324a] bg-[#0b1120] px-2 text-xs text-slate-200 focus:border-[#2563eb] focus:outline-none disabled:opacity-60"
            >
              <option value="TCP">TCP</option>
              <option value="UDP">UDP</option>
            </select>
            {editable && (
              <button
                type="button"
                onClick={() => onChange(ports.filter((_, idx) => idx !== i))}
                className="h-8 w-[22px] flex items-center justify-center text-slate-500 hover:text-red-400 cursor-pointer"
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
