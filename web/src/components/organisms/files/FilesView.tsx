import type { MouseEvent } from 'react'
import type { FileEntry } from '../../../types/files'
import { FileItemCard } from '../../molecules/FileItemCard'
import { FileItemRow } from '../../molecules/FileItemRow'

interface FilesViewProps {
  entries: FileEntry[]
  selectedPath: string | null
  viewMode: 'grid' | 'list'
  onSelect: (entry: FileEntry) => void
  onOpen: (entry: FileEntry) => void
  onEntryContextMenu: (entry: FileEntry, e: MouseEvent) => void
  onEmptyContextMenu: (e: MouseEvent) => void
}

export function FilesView({
  entries,
  selectedPath,
  viewMode,
  onSelect,
  onOpen,
  onEntryContextMenu,
  onEmptyContextMenu,
}: FilesViewProps) {
  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault()
        onEmptyContextMenu(e)
      }}
      className="flex-1 overflow-y-auto px-4 md:px-7 pt-1 pb-6"
    >
      {viewMode === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
          {entries.map((entry) => (
            <FileItemCard
              key={entry.path}
              entry={entry}
              selected={selectedPath === entry.path}
              onSelect={() => onSelect(entry)}
              onOpen={() => onOpen(entry)}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onEntryContextMenu(entry, e)
              }}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          {entries.map((entry) => (
            <FileItemRow
              key={entry.path}
              entry={entry}
              selected={selectedPath === entry.path}
              onSelect={() => onSelect(entry)}
              onOpen={() => onOpen(entry)}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onEntryContextMenu(entry, e)
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
