import type { MouseEvent } from 'react'
import type { FileEntry } from '../../types/files'
import { formatFileSize } from '../../utils/format'
import { FileGlyph, FolderGlyph } from '../FileIcons'

interface FileItemRowProps {
  entry: FileEntry
  selected: boolean
  onSelect: () => void
  onOpen: () => void
  onContextMenu: (e: MouseEvent) => void
}

export function FileItemRow({
  entry,
  selected,
  onSelect,
  onOpen,
  onContextMenu,
}: FileItemRowProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      onDoubleClick={onOpen}
      onContextMenu={onContextMenu}
      className={`px-3 py-2 rounded-xl border flex items-center justify-between text-xs transition-colors cursor-pointer ${
        selected
          ? 'border-[#2563eb] bg-[#172554]/60'
          : 'border-transparent hover:bg-[#151e32]/70'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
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
