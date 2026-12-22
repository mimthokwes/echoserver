import { Plus } from 'lucide-react'
import { Button } from '../ui'

interface KeyValuePair {
  left: string
  right: string
}

interface KeyValueEditorProps {
  title: string
  leftPlaceholder: string
  rightPlaceholder: string
  items: KeyValuePair[]
  onChange: (next: KeyValuePair[]) => void
  editable?: boolean
}

export function KeyValueEditor({
  title,
  leftPlaceholder,
  rightPlaceholder,
  items,
  onChange,
  editable = true,
}: KeyValueEditorProps) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-medium text-slate-300">{title}</span>
        {editable && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => onChange([...items, { left: '', right: '' }])}
          >
            <Plus className="h-3 w-3" /> Add
          </Button>
        )}
      </div>
      <div className="flex flex-col gap-2">
        {items.map((item, i) => (
          <div
            key={i}
            className={`grid gap-1.5 md:gap-2 items-center ${
              editable
                ? 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_22px]'
                : 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'
            }`}
          >
            <input
              placeholder={leftPlaceholder}
              disabled={!editable}
              value={item.left}
              onChange={(e) =>
                onChange(
                  items.map((it, idx) =>
                    idx === i ? { ...it, left: e.target.value } : it,
                  ),
                )
              }
              className="min-w-0 w-full h-10 md:h-8 rounded-lg border border-[#24324a] bg-[#0b1120] px-2.5 text-xs text-slate-100 font-mono focus:border-[#2563eb] focus:outline-none disabled:opacity-60"
            />
            <input
              placeholder={rightPlaceholder}
              disabled={!editable}
              value={item.right}
              onChange={(e) =>
                onChange(
                  items.map((it, idx) =>
                    idx === i ? { ...it, right: e.target.value } : it,
                  ),
                )
              }
              className="min-w-0 w-full h-10 md:h-8 rounded-lg border border-[#24324a] bg-[#0b1120] px-2.5 text-xs text-slate-100 font-mono focus:border-[#2563eb] focus:outline-none disabled:opacity-60"
            />
            {editable && (
              <button
                type="button"
                onClick={() => onChange(items.filter((_, idx) => idx !== i))}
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
