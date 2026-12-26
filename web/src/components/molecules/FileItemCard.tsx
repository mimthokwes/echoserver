import { useRef, type MouseEvent } from 'react'
import { Check } from 'lucide-react'
import type { FileEntry } from '../../types/files'
import { formatFileSize } from '../../utils/format'
import { FileGlyph, FolderGlyph } from '../FileIcons'

interface FileItemCardProps {
  entry: FileEntry
  selected: boolean
  focused?: boolean
  selectionMode?: boolean
  onSelect: (e: MouseEvent) => void
  onOpen: () => void
  onContextMenu: (e: MouseEvent) => void
  onLongPress?: () => void
}

export function FileItemCard({
  entry,
  selected,
  focused = false,
  selectionMode = false,
  onSelect,
  onOpen,
  onContextMenu,
  onLongPress,
}: FileItemCardProps) {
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
      className={`group relative rounded-2xl border p-3 flex flex-col items-center text-center transition-colors cursor-pointer select-none ${
        selected
          ? 'border-[#2563eb] bg-[#172554]/60'
          : focused
            ? 'border-blue-400/50 bg-[#151e32]/90'
            : 'border-transparent hover:bg-[#151e32]/70'
      }`}
    >
      {(selected || selectionMode) && (
        <span
          className={`absolute top-2 left-2 h-5 w-5 rounded-full flex items-center justify-center border transition-colors ${
            selected
              ? 'bg-[#2563eb] border-[#2563eb] text-white'
              : 'bg-[#0f172a]/80 border-slate-500/70 text-transparent'
          }`}
        >
          <Check className="h-3 w-3 stroke-[3]" />
        </span>
      )}
      <div className="mb-2.5 flex items-center justify-center h-[72px]">
        {entry.is_dir ? (
          <FolderGlyph name={entry.name} />
        ) : (
          <FileGlyph path={entry.path} name={entry.name} ext={entry.ext} />
        )}
      </div>
      <span className="text-xs font-medium text-slate-100 truncate w-full">
        {entry.name}
      </span>
      <span className="text-[10px] text-slate-500 mt-0.5 font-mono">
        {entry.is_dir
          ? `${entry.item_count ?? 0} items`
          : formatFileSize(entry.size)}
      </span>
    </button>
  )
}
