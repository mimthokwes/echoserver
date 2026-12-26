import { useRef, type MouseEvent } from 'react'
import { Check } from 'lucide-react'
import type { FileEntry } from '../../types/files'
import { formatFileSize } from '../../utils/format'
import { FileGlyph, FolderGlyph } from '../FileIcons'

interface FileItemRowProps {
  entry: FileEntry
  selected: boolean
  focused?: boolean
  selectionMode?: boolean
  onSelect: (e: MouseEvent) => void
  onOpen: () => void
  onContextMenu: (e: MouseEvent) => void
  onLongPress?: () => void
}

export function FileItemRow({
  entry,
  selected,
  focused = false,
  selectionMode = false,
  onSelect,
  onOpen,
  onContextMenu,
  onLongPress,
}: FileItemRowProps) {
  const pressTimerRef = useRef<number | null>(null)
  const longPressedRef = useRef(false)

  function clearPressTimer() {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current)
      pressTimerRef.current = null
    }
  }

  return (
    <button
      type="button"
      data-file-item="true"
      onClick={(e) => {
        e.stopPropagation()
        if (longPressedRef.current) {
          longPressedRef.current = false
          return
        }
        onSelect(e)
      }}
      onDoubleClick={(e) => {
        e.stopPropagation()
        onOpen()
      }}
      onContextMenu={onContextMenu}
      onTouchStart={() => {
        if (!onLongPress) return
        longPressedRef.current = false
        clearPressTimer()
        pressTimerRef.current = window.setTimeout(() => {
          longPressedRef.current = true
          onLongPress()
        }, 450)
      }}
      onTouchMove={clearPressTimer}
      onTouchEnd={clearPressTimer}
      onTouchCancel={clearPressTimer}
      className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between text-xs transition-colors cursor-pointer select-none ${
        selected
          ? 'border-[#2563eb] bg-[#172554]/60'
          : focused
            ? 'border-blue-400/50 bg-[#151e32]/90'
            : 'border-transparent hover:bg-[#151e32]/70'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        {(selected || selectionMode) && (
          <span
            className={`h-4 w-4 shrink-0 rounded-full flex items-center justify-center border transition-colors ${
              selected
                ? 'bg-[#2563eb] border-[#2563eb] text-white'
                : 'bg-[#0f172a]/80 border-slate-500/70 text-transparent'
            }`}
          >
            <Check className="h-2.5 w-2.5 stroke-[3]" />
          </span>
        )}
        {entry.is_dir ? (
          <FolderGlyph name={entry.name} size="sm" />
        ) : (
          <FileGlyph
            path={entry.path}
            name={entry.name}
            ext={entry.ext}
            size="sm"
          />
        )}
        <span className="text-slate-100 font-medium truncate">
          {entry.name}
        </span>
      </div>
      <span className="text-[11px] text-slate-500 font-mono shrink-0 ml-4">
        {entry.is_dir
          ? `${entry.item_count ?? 0} items`
          : formatFileSize(entry.size)}
      </span>
    </button>
  )
}
