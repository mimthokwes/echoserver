import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { CheckSquare, Trash2, X } from 'lucide-react'
import { useFileBrowser } from '../hooks/useFileBrowser'
import type { FileEntry } from '../types/files'
import { CodeEditorModal } from './CodeEditorModal'
import { isEditableTextFile, isImageFile } from './FileIcons'
import {
  EmptyAreaContextMenu,
  FileItemContextMenu,
} from './molecules/FileContextMenu'
import { FilesSidebar } from './organisms/files/FilesSidebar'
import { FilesToolbar } from './organisms/files/FilesToolbar'
import { FilesView } from './organisms/files/FilesView'
import { ImagePreviewModal } from './organisms/files/ImagePreviewModal'
import { Button } from './ui'

interface FilesManagerModalProps {
  open: boolean
  onClose: () => void
}

export function FilesManagerModal({ open, onClose }: FilesManagerModalProps) {
  const {
    locations,
    currentPath,
    entries,
    selectedPaths,
    focusIndex,
    selectEntry,
    selectRangeTo,
    selectAll,
    clearSelection,
    setSingleSelection,
    error,
    loadDir,
    createFolder,
    createFile,
    uploadFiles,
    copyEntry,
    renameEntry,
    deleteEntry,
    deleteEntries,
    ejectExternal,
  } = useFileBrowser(open)

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [selectionMode, setSelectionMode] = useState(false)
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)
  const [deletingBulk, setDeletingBulk] = useState(false)
  const [newFolderMode, setNewFolderMode] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [newFileMode, setNewFileMode] = useState(false)
  const [newFileName, setNewFileName] = useState('')
  const [renameTarget, setRenameTarget] = useState<FileEntry | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [contextMenu, setContextMenu] = useState<{
    entry: FileEntry
    x: number
    y: number
  } | null>(null)
  const [emptyMenu, setEmptyMenu] = useState<{ x: number; y: number } | null>(
    null,
  )
  const [copiedToast, setCopiedToast] = useState(false)
  const [previewImage, setPreviewImage] = useState<FileEntry | null>(null)
  const [editingFile, setEditingFile] = useState<FileEntry | null>(null)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const uploadRef = useRef<HTMLInputElement>(null)
  const folderUploadRef = useRef<HTMLInputElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setConfirmBulkDelete(false)
    if (selectedPaths.size === 0 && !open) {
      setSelectionMode(false)
    }
  }, [selectedPaths, open])

  useEffect(() => {
    setSelectionMode(false)
  }, [currentPath])

  useEffect(() => {
    if (!open || previewImage || editingFile) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (contextMenu || emptyMenu) {
          setContextMenu(null)
          setEmptyMenu(null)
        } else if (mobileDrawerOpen) {
          setMobileDrawerOpen(false)
        } else if (confirmBulkDelete) {
          setConfirmBulkDelete(false)
        } else if (selectedPaths.size > 0 || selectionMode) {
          clearSelection()
          setSelectionMode(false)
        } else {
          onClose()
        }
        return
      }

      const activeTag = (document.activeElement as HTMLElement | null)?.tagName
      if (
        activeTag === 'INPUT' ||
        activeTag === 'TEXTAREA' ||
        newFolderMode ||
        newFileMode ||
        renameTarget
      ) {
        return
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        selectAll()
        return
      }

      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedPaths.size > 0
      ) {
        e.preventDefault()
        if (!confirmBulkDelete) {
          setConfirmBulkDelete(true)
        } else if (!deletingBulk) {
          setDeletingBulk(true)
          void deleteEntries(Array.from(selectedPaths)).finally(() => {
            setDeletingBulk(false)
            setConfirmBulkDelete(false)
            setSelectionMode(false)
          })
        }
        return
      }

      if (entries.length === 0) return

      const getGridCols = () => {
        if (viewMode !== 'grid' || !gridRef.current) return 1
        const cols = window
          .getComputedStyle(gridRef.current)
          .gridTemplateColumns.split(' ')
          .filter(Boolean).length
        return Math.max(1, cols)
      }

      let nextIdx: number | null = null
      if (e.key === 'ArrowRight') {
        nextIdx = focusIndex === null ? 0 : Math.min(entries.length - 1, focusIndex + 1)
      } else if (e.key === 'ArrowLeft') {
        nextIdx = focusIndex === null ? entries.length - 1 : Math.max(0, focusIndex - 1)
      } else if (e.key === 'ArrowDown') {
        const step = getGridCols()
        nextIdx = focusIndex === null ? 0 : Math.min(entries.length - 1, focusIndex + step)
      } else if (e.key === 'ArrowUp') {
        const step = getGridCols()
        nextIdx =
          focusIndex === null ? entries.length - 1 : Math.max(0, focusIndex - step)
      }

      if (nextIdx !== null) {
        e.preventDefault()
        selectRangeTo(nextIdx, e.shiftKey)
      }
    }
    const onClick = () => {
      setContextMenu(null)
      setEmptyMenu(null)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('click', onClick)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('click', onClick)
    }
  }, [
    open,
    previewImage,
    editingFile,
    contextMenu,
    emptyMenu,
    mobileDrawerOpen,
    confirmBulkDelete,
    deletingBulk,
    selectedPaths,
    selectionMode,
    newFolderMode,
    newFileMode,
    renameTarget,
    entries.length,
    viewMode,
    focusIndex,
    selectAll,
    selectRangeTo,
    clearSelection,
    deleteEntries,
    onClose,
  ])

  if (!open) return null

  async function handleCreateFolder() {
    if (!newFolderName.trim()) return
    if (await createFolder(newFolderName.trim())) {
      setNewFolderName('')
      setNewFolderMode(false)
    }
  }

  async function handleCreateFile() {
    const name = newFileName.trim()
    if (!name) return
    const created = await createFile(name)
    if (created) {
      setNewFileName('')
      setNewFileMode(false)
      setEditingFile(created)
    }
  }

  async function handleUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files
    if (!files || files.length === 0) return
    await uploadFiles(files)
    e.target.value = ''
  }

  async function handleRename() {
    if (!renameTarget || !renameDraft.trim()) return
    if (await renameEntry(renameTarget, renameDraft.trim())) {
      setRenameTarget(null)
    }
  }

  function handleOpenEntry(entry: FileEntry) {
    if (entry.is_dir) loadDir(entry.path)
    else if (isImageFile(entry.ext)) setPreviewImage(entry)
    else if (isEditableTextFile(entry.ext, entry.name)) setEditingFile(entry)
  }

  async function handleCopyPath(entry: FileEntry) {
    try {
      await navigator.clipboard.writeText(entry.path)
      setCopiedToast(true)
      setTimeout(() => setCopiedToast(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  const dataPath = locations?.shortcuts.find((s) => s.id === 'data')?.path ?? ''

  return (
    <>
      <div className="fixed inset-0 z-50 flex bg-[#0f172a]">
        <div className="flex w-full h-full bg-[#0f172a]">
          <FilesSidebar
            locations={locations}
            currentPath={currentPath}
            onNavigate={loadDir}
            onEject={ejectExternal}
            mobileOpen={mobileDrawerOpen}
            onMobileClose={() => setMobileDrawerOpen(false)}
          />

          <div className="flex-1 flex flex-col min-w-0">
            <input
              ref={uploadRef}
              type="file"
              multiple
              onChange={handleUpload}
              className="hidden"
            />
            <input
              ref={folderUploadRef}
              type="file"
              multiple
              webkitdirectory=""
              onChange={handleUpload}
              className="hidden"
            />

            <FilesToolbar
              currentPath={currentPath}
              dataPath={dataPath}
              viewMode={viewMode}
              onNavigate={loadDir}
              onUploadFilesClick={() => uploadRef.current?.click()}
              onNewFolderClick={() => setNewFolderMode(true)}
              onToggleView={() =>
                setViewMode((v) => (v === 'grid' ? 'list' : 'grid'))
              }
              onOpenDrawer={() => setMobileDrawerOpen(true)}
              onClose={onClose}
            />

            <div className="px-4 md:px-7 pb-3 flex items-center justify-between gap-2 text-xs text-slate-400 min-h-[32px]">
              {selectedPaths.size > 0 || selectionMode ? (
                <div className="flex items-center flex-wrap gap-2">
                  <span className="text-blue-300 font-semibold">
                    {selectedPaths.size} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      clearSelection()
                      setSelectionMode(false)
                      setConfirmBulkDelete(false)
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#151e32] hover:bg-[#1e293b] text-slate-300 inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                    Clear
                  </button>
                  {selectedPaths.size > 0 && (
                    <button
                      type="button"
                      disabled={deletingBulk}
                      onClick={async () => {
                        if (!confirmBulkDelete) {
                          setConfirmBulkDelete(true)
                          return
                        }
                        setDeletingBulk(true)
                        await deleteEntries(Array.from(selectedPaths))
                        setDeletingBulk(false)
                        setConfirmBulkDelete(false)
                        setSelectionMode(false)
                      }}
                      className={`px-3 py-1 rounded-lg inline-flex items-center gap-1.5 font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                        confirmBulkDelete
                          ? 'bg-red-600 hover:bg-red-500 text-white'
                          : 'bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {deletingBulk
                        ? 'Deleting...'
                        : confirmBulkDelete
                          ? `Confirm delete ${selectedPaths.size}?`
                          : `Delete (${selectedPaths.size})`}
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <span>Total {entries.length} items</span>
                  {entries.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectionMode(true)}
                      className="px-2 py-0.5 rounded-md bg-[#151e32] hover:bg-[#1e293b] text-slate-300 inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <CheckSquare className="h-3 w-3" />
                      Select
                    </button>
                  )}
                </div>
              )}
              {copiedToast && (
                <span className="text-emerald-400 font-medium">
                  Path copied to clipboard
                </span>
              )}
            </div>

            {newFolderMode && (
              <div className="px-7 pb-3 flex items-center gap-2">
                <input
                  type="text"
                  autoFocus
                  placeholder="New folder name..."
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()}
                  className="h-8 w-56 rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-xs text-slate-100 focus:border-[#2563eb] focus:outline-none"
                />
                <Button size="sm" onClick={handleCreateFolder}>
                  Create
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setNewFolderMode(false)}
                >
                  Cancel
                </Button>
              </div>
            )}

            {newFileMode && (
              <div className="px-7 pb-3 flex items-center gap-2">
                <input
                  type="text"
                  autoFocus
                  placeholder="New file name (e.g. notes.txt)..."
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateFile()}
                  className="h-8 w-64 rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-xs text-slate-100 focus:border-[#2563eb] focus:outline-none"
                />
                <Button size="sm" onClick={handleCreateFile}>
                  Create &amp; Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setNewFileMode(false)}
                >
                  Cancel
                </Button>
              </div>
            )}

            {renameTarget && (
              <div className="px-7 pb-3 flex items-center gap-2">
                <input
                  type="text"
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleRename()}
                  className="h-8 w-56 rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-xs text-slate-100 focus:border-[#2563eb] focus:outline-none"
                />
                <Button size="sm" onClick={handleRename}>
                  Rename
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setRenameTarget(null)}
                >
                  Cancel
                </Button>
              </div>
            )}

            {error && (
              <div className="mx-7 mb-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </div>
            )}

            <FilesView
              entries={entries}
              selectedPaths={selectedPaths}
              focusIndex={focusIndex}
              selectionMode={selectionMode}
              viewMode={viewMode}
              gridRef={gridRef}
              onSelect={(idx, e) => {
                selectEntry(idx, {
                  ctrl: e.shiftKey || e.ctrlKey || e.metaKey || selectionMode,
                })
              }}
              onClearSelection={() => {
                if (selectedPaths.size > 0) clearSelection()
                if (selectionMode) setSelectionMode(false)
              }}
              onLongPressSelect={(idx) => {
                setSelectionMode(true)
                selectEntry(idx, { ctrl: true })
              }}
              onOpen={handleOpenEntry}
              onEntryContextMenu={(entry, e) => {
                if (!selectedPaths.has(entry.path)) {
                  setSingleSelection(entry)
                }
                setEmptyMenu(null)
                setContextMenu({
                  entry,
                  x: Math.min(e.clientX, Math.max(12, window.innerWidth - 190)),
                  y: Math.min(e.clientY, Math.max(12, window.innerHeight - 260)),
                })
              }}
              onEmptyContextMenu={(e) => {
                setContextMenu(null)
                setEmptyMenu({
                  x: Math.min(e.clientX, Math.max(12, window.innerWidth - 200)),
                  y: Math.min(e.clientY, Math.max(12, window.innerHeight - 230)),
                })
              }}
            />
          </div>
        </div>
      </div>

      {contextMenu && (
        <FileItemContextMenu
          entry={contextMenu.entry}
          selectedCount={
            selectedPaths.has(contextMenu.entry.path) ? selectedPaths.size : 1
          }
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          onOpen={handleOpenEntry}
          onCopyPath={handleCopyPath}
          onRename={(target) => {
            setRenameTarget(target)
            setRenameDraft(target.name)
          }}
          onCopy={copyEntry}
          onDelete={deleteEntry}
          onDeleteSelected={async () => {
            await deleteEntries(Array.from(selectedPaths))
            setSelectionMode(false)
          }}
        />
      )}

      {emptyMenu && (
        <EmptyAreaContextMenu
          x={emptyMenu.x}
          y={emptyMenu.y}
          onClose={() => setEmptyMenu(null)}
          onNewFile={() => {
            setNewFolderMode(false)
            setNewFileMode(true)
          }}
          onNewFolder={() => {
            setNewFileMode(false)
            setNewFolderMode(true)
          }}
          onUploadFiles={() => uploadRef.current?.click()}
          onUploadFolder={() => folderUploadRef.current?.click()}
          onSelectAll={entries.length > 0 ? selectAll : undefined}
          onRefresh={() => loadDir(currentPath)}
        />
      )}

      <CodeEditorModal
        file={editingFile}
        onClose={() => setEditingFile(null)}
        onSaved={() => loadDir(currentPath)}
      />

      <ImagePreviewModal
        image={previewImage}
        onClose={() => setPreviewImage(null)}
      />
    </>
  )
}
