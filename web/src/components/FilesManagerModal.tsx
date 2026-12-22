import { useEffect, useRef, useState, type ChangeEvent } from 'react'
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
    selected,
    setSelected,
    error,
    loadDir,
    createFolder,
    createFile,
    uploadFiles,
    copyEntry,
    renameEntry,
    deleteEntry,
    ejectExternal,
  } = useFileBrowser(open)

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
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

  useEffect(() => {
    if (!open || previewImage || editingFile) return
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (contextMenu || emptyMenu) {
          setContextMenu(null)
          setEmptyMenu(null)
        } else if (mobileDrawerOpen) {
          setMobileDrawerOpen(false)
        } else {
          onClose()
        }
      }
    }
    const onClick = () => {
      setContextMenu(null)
      setEmptyMenu(null)
    }
    window.addEventListener('keydown', onEsc)
    window.addEventListener('click', onClick)
    return () => {
      window.removeEventListener('keydown', onEsc)
      window.removeEventListener('click', onClick)
    }
  }, [
    open,
    previewImage,
    editingFile,
    contextMenu,
    emptyMenu,
    mobileDrawerOpen,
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

            <div className="px-4 md:px-7 pb-3 flex items-center justify-between text-xs text-slate-400">
              <span>Total {entries.length} items</span>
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
              selectedPath={selected?.path ?? null}
              viewMode={viewMode}
              onSelect={setSelected}
              onOpen={handleOpenEntry}
              onEntryContextMenu={(entry, e) => {
                setSelected(entry)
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
