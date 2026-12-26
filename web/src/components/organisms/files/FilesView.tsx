import { useEffect, useRef, type MouseEvent, type RefObject } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { FileEntry } from '../../../types/files'
import { FileItemCard } from '../../molecules/FileItemCard'
import { FileItemRow } from '../../molecules/FileItemRow'

interface FilesViewProps {
  entries: FileEntry[]
  selectedPaths: Set<string>
  focusIndex: number | null
  selectionMode: boolean
  viewMode: 'grid' | 'list'
  gridRef?: RefObject<HTMLDivElement | null>
  onSelect: (index: number, e: MouseEvent) => void
  onClearSelection: () => void
  onLongPressSelect: (index: number) => void
  onOpen: (entry: FileEntry) => void
  onEntryContextMenu: (entry: FileEntry, e: MouseEvent) => void
  onEmptyContextMenu: (e: MouseEvent) => void
}

const VIRTUAL_THRESHOLD = 50

export function FilesView({
  entries,
  selectedPaths,
  focusIndex,
  selectionMode,
  viewMode,
  gridRef,
  onSelect,
  onClearSelection,
  onLongPressSelect,
  onOpen,
  onEntryContextMenu,
  onEmptyContextMenu,
}: FilesViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const useVirtualList = viewMode === 'list' && entries.length > VIRTUAL_THRESHOLD

  const rowVirtualizer = useVirtualizer({
    count: useVirtualList ? entries.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 48,
    overscan: 10,
  })

  useEffect(() => {
    if (focusIndex === null || focusIndex < 0 || focusIndex >= entries.length) {
      return
    }
    if (useVirtualList) {
      rowVirtualizer.scrollToIndex(focusIndex, { align: 'auto' })
      return
    }
    const container = scrollRef.current
    if (!container) return
    const items = container.querySelectorAll<HTMLElement>('[data-file-item="true"]')
    items[focusIndex]?.scrollIntoView({ block: 'nearest' })
  }, [focusIndex, entries.length, useVirtualList, rowVirtualizer])

  return (
    <div
      ref={scrollRef}
      onClick={onClearSelection}
      onContextMenu={(e) => {
        e.preventDefault()
        onEmptyContextMenu(e)
      }}
      className="flex-1 overflow-y-auto px-4 md:px-7 pt-1 pb-6"
    >
      {viewMode === 'grid' ? (
        <div
          ref={gridRef}
          className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3"
        >
          {entries.map((entry, idx) => (
            <FileItemCard
              key={entry.path}
              entry={entry}
              selected={selectedPaths.has(entry.path)}
              focused={focusIndex === idx}
              selectionMode={selectionMode}
              onSelect={(e) => onSelect(idx, e)}
              onLongPress={() => onLongPressSelect(idx)}
              onOpen={() => onOpen(entry)}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onEntryContextMenu(entry, e)
              }}
            />
          ))}
        </div>
      ) : useVirtualList ? (
        <div
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
            width: '100%',
            position: 'relative',
          }}
        >
          {rowVirtualizer.getVirtualItems().map((vRow) => {
            const entry = entries[vRow.index]
            return (
              <div
                key={entry.path}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  transform: `translateY(${vRow.start}px)`,
                }}
                className="pb-1"
              >
                <FileItemRow
                  entry={entry}
                  selected={selectedPaths.has(entry.path)}
                  focused={focusIndex === vRow.index}
                  selectionMode={selectionMode}
                  onSelect={(e) => onSelect(vRow.index, e)}
                  onLongPress={() => onLongPressSelect(vRow.index)}
                  onOpen={() => onOpen(entry)}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    onEntryContextMenu(entry, e)
                  }}
                />
              </div>
            )
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          {entries.map((entry, idx) => (
            <FileItemRow
              key={entry.path}
              entry={entry}
              selected={selectedPaths.has(entry.path)}
              focused={focusIndex === idx}
              selectionMode={selectionMode}
              onSelect={(e) => onSelect(idx, e)}
              onLongPress={() => onLongPressSelect(idx)}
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
