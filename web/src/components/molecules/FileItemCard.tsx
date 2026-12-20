import type { MouseEvent } from 'react'
import type { FileEntry } from '../../types/files'
import { formatFileSize } from '../../utils/format'
import { FileGlyph, FolderGlyph } from '../FileIcons'

interface FileItemCardProps {
  entry: FileEntry
  selected: boolean
  onSelect: () => void
  onOpen: () => void
  onContextMenu: (e: MouseEvent) => void
}

export function FileItemCard({
  entry,
  selected,
  onSelect,
  onOpen,
  onContextMenu,
}: FileItemCardProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      onDoubleClick={onOpen}
      onContextMenu={onContextMenu}
      className={`group relative rounded-2xl border p-3 flex flex-col items-center text-center transition-colors cursor-pointer ${
        selected
          ? 'border-[#2563eb] bg-[#172554]/60'
          : 'border-transparent hover:bg-[#151e32]/70'
      }`}
    >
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
