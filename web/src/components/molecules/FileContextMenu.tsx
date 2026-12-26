import { useEffect, useState } from 'react'
import {
  CheckSquare,
  FilePlus,
  FolderPlus,
  FolderUp,
  RefreshCw,
  Upload,
} from 'lucide-react'
import type { FileEntry } from '../../types/files'
import { isEditableTextFile } from '../FileIcons'

interface FileItemContextMenuProps {
  entry: FileEntry
  selectedCount?: number
  x: number
  y: number
  onClose: () => void
  onOpen: (entry: FileEntry) => void
  onCopyPath: (entry: FileEntry) => void
  onRename: (entry: FileEntry) => void
  onCopy: (entry: FileEntry) => void
  onDelete: (entry: FileEntry) => void
  onDeleteSelected?: () => void
}

export function FileItemContextMenu({
  entry,
  selectedCount = 1,
  x,
  y,
  onClose,
  onOpen,
  onCopyPath,
  onRename,
  onCopy,
  onDelete,
  onDeleteSelected,
}: FileItemContextMenuProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    setConfirmDelete(false)
  }, [entry.path, selectedCount])

  if (selectedCount > 1 && onDeleteSelected) {
    return (
      <div
        style={{ left: x, top: y }}
        onClick={(e) => e.stopPropagation()}
        className="fixed z-[55] w-48 rounded-xl border border-[#24324a] bg-[#111827] py-1.5 shadow-2xl text-xs"
      >
        <div className="px-3.5 py-1.5 text-[11px] text-slate-400 font-medium">
          {selectedCount} items selected
        </div>
        <div className="my-1 border-t border-[#1e293b]" />
        <button
          type="button"
          onClick={() => {
            if (!confirmDelete) {
              setConfirmDelete(true)
              return
            }
            onClose()
            onDeleteSelected()
          }}
          className={`w-full px-3.5 py-2 text-left cursor-pointer transition-colors ${
            confirmDelete
              ? 'bg-red-500/15 text-red-400 font-semibold hover:bg-red-500/25'
              : 'text-red-400 hover:bg-red-500/10'
          }`}
        >
          {confirmDelete
            ? `Confirm delete ${selectedCount}?`
            : `Delete ${selectedCount} items`}
        </button>
      </div>
    )
  }

  const canOpen =
    entry.is_dir || isEditableTextFile(entry.ext, entry.name)

  return (
    <div
      style={{ left: x, top: y }}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-[55] w-44 rounded-xl border border-[#24324a] bg-[#111827] py-1.5 shadow-2xl text-xs"
    >
      {canOpen && (
        <button
          type="button"
          onClick={() => {
            onClose()
            onOpen(entry)
          }}
          className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] cursor-pointer"
        >
          {entry.is_dir ? 'Open' : 'Edit'}
        </button>
      )}

      {!entry.is_dir && (
        <a
          href={`/api/files/download?path=${encodeURIComponent(entry.path)}`}
          onClick={onClose}
          className="block w-full px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32]"
        >
          Download
        </a>
      )}

      <button
        type="button"
        onClick={() => {
          onClose()
          onCopyPath(entry)
        }}
        className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] cursor-pointer"
      >
        Copy path
      </button>

      <button
        type="button"
        onClick={() => {
          onClose()
          onRename(entry)
        }}
        className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] cursor-pointer"
      >
        Rename
      </button>

      <button
        type="button"
        onClick={() => {
          onClose()
          onCopy(entry)
        }}
        className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] cursor-pointer"
      >
        Copy
      </button>

      <div className="my-1 border-t border-[#1e293b]" />

      <button
        type="button"
        onClick={() => {
          if (!confirmDelete) {
            setConfirmDelete(true)
            return
          }
          onClose()
          onDelete(entry)
        }}
        className={`w-full px-3.5 py-2 text-left cursor-pointer transition-colors ${
          confirmDelete
            ? 'bg-red-500/15 text-red-400 font-semibold hover:bg-red-500/25'
            : 'text-red-400 hover:bg-red-500/10'
        }`}
      >
        {confirmDelete ? 'Are you sure?' : 'Delete'}
      </button>
    </div>
  )
}

interface EmptyAreaContextMenuProps {
  x: number
  y: number
  onClose: () => void
  onNewFile: () => void
  onNewFolder: () => void
  onUploadFiles: () => void
  onUploadFolder: () => void
  onSelectAll?: () => void
  onRefresh: () => void
}

export function EmptyAreaContextMenu({
  x,
  y,
  onClose,
  onNewFile,
  onNewFolder,
  onUploadFiles,
  onUploadFolder,
  onSelectAll,
  onRefresh,
}: EmptyAreaContextMenuProps) {
  return (
    <div
      style={{ left: x, top: y }}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-[55] w-48 rounded-xl border border-[#24324a] bg-[#111827] py-1.5 shadow-2xl text-xs"
    >
      <button
        type="button"
        onClick={() => {
          onClose()
          onNewFile()
        }}
        className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] flex items-center gap-2.5 cursor-pointer"
      >
        <FilePlus className="h-3.5 w-3.5 text-blue-400" />
        New file
      </button>
      <button
        type="button"
        onClick={() => {
          onClose()
          onNewFolder()
        }}
        className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] flex items-center gap-2.5 cursor-pointer"
      >
        <FolderPlus className="h-3.5 w-3.5 text-amber-400" />
        New folder
      </button>

      <div className="my-1 border-t border-[#1e293b]" />

      <button
        type="button"
        onClick={() => {
          onClose()
          onUploadFiles()
        }}
        className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] flex items-center gap-2.5 cursor-pointer"
      >
        <Upload className="h-3.5 w-3.5 text-sky-400" />
        Upload files
      </button>
      <button
        type="button"
        onClick={() => {
          onClose()
          onUploadFolder()
        }}
        className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] flex items-center gap-2.5 cursor-pointer"
      >
        <FolderUp className="h-3.5 w-3.5 text-emerald-400" />
        Upload folder
      </button>

      <div className="my-1 border-t border-[#1e293b]" />

      {onSelectAll && (
        <button
          type="button"
          onClick={() => {
            onClose()
            onSelectAll()
          }}
          className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] flex items-center gap-2.5 cursor-pointer"
        >
          <CheckSquare className="h-3.5 w-3.5 text-blue-400" />
          Select all
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          onClose()
          onRefresh()
        }}
        className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] flex items-center gap-2.5 cursor-pointer"
      >
        <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
        Refresh
      </button>
    </div>
  )
}
