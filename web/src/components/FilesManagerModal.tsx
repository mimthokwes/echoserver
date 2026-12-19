import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  ChevronRight,
  Download,
  Film,
  Folder,
  FolderPlus,
  HardDrive,
  Layers,
  LayoutGrid,
  List,
  Plus,
  Upload,
  Usb,
  X,
} from 'lucide-react'
import { apiFetch, ApiError } from '../api/client'
import { CodeEditorModal } from './CodeEditorModal'
import {
  FileGlyph,
  FolderGlyph,
  isEditableTextFile,
  isImageFile,
} from './FileIcons'
import { Button, Modal, Popover } from './ui'

interface FileLocation {
  id: string
  label: string
  path: string
  kind: 'shortcut' | 'external'
  size_label?: string | null
}

interface LocationsResponse {
  shortcuts: FileLocation[]
  externals: FileLocation[]
  used_bytes: number
  total_bytes: number
}

interface FileEntry {
  name: string
  path: string
  is_dir: boolean
  size: number
  item_count: number | null
  ext: string
}

interface ListFilesResponse {
  path: string
  entries: FileEntry[]
}

interface FilesManagerModalProps {
  open: boolean
  onClose: () => void
}

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

function fmtGB(bytes: number): string {
  return (bytes / (1024 * 1024 * 1024)).toFixed(1)
}

function ShortcutIcon({ id }: { id: string }) {
  if (id === 'root') return <HardDrive className="h-4 w-4 shrink-0" />
  if (id === 'stacks') return <Layers className="h-4 w-4 shrink-0" />
  if (id === 'downloads') return <Download className="h-4 w-4 shrink-0" />
  if (id === 'media') return <Film className="h-4 w-4 shrink-0" />
  return <Folder className="h-4 w-4 shrink-0" />
}

export function FilesManagerModal({ open, onClose }: FilesManagerModalProps) {
  const [locations, setLocations] = useState<LocationsResponse | null>(null)
  const [currentPath, setCurrentPath] = useState('')
  const [entries, setEntries] = useState<FileEntry[]>([])
  const [selected, setSelected] = useState<FileEntry | null>(null)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [createMenuOpen, setCreateMenuOpen] = useState(false)
  const [newFolderMode, setNewFolderMode] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [renameTarget, setRenameTarget] = useState<FileEntry | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [previewImage, setPreviewImage] = useState<FileEntry | null>(null)
  const [editingFile, setEditingFile] = useState<FileEntry | null>(null)
  const [error, setError] = useState<string | null>(null)
  const uploadRef = useRef<HTMLInputElement>(null)

  const loadDir = useCallback(async (path?: string) => {
    setError(null)
    setSelected(null)
    try {
      const q = path ? `?path=${encodeURIComponent(path)}` : ''
      const res = await apiFetch<ListFilesResponse>(`/api/files${q}`)
      setCurrentPath(res.path)
      setEntries(res.entries)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load directory')
    }
  }, [])

  const loadLocations = useCallback(() => {
    apiFetch<LocationsResponse>('/api/files/locations')
      .then(setLocations)
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!open) return
    loadLocations()
    loadDir()
  }, [open, loadLocations, loadDir])

  useEffect(() => {
    if (!open || previewImage || editingFile) return
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onEsc)
    return () => window.removeEventListener('keydown', onEsc)
  }, [open, previewImage, editingFile, onClose])

  if (!open) return null

  async function handleCreateFolder() {
    if (!newFolderName.trim()) return
    try {
      await apiFetch('/api/files/folder', {
        method: 'POST',
        body: JSON.stringify({ parent: currentPath, name: newFolderName.trim() }),
      })
      setNewFolderName('')
      setNewFolderMode(false)
      loadDir(currentPath)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create folder')
    }
  }

  async function handleUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files
    if (!files || files.length === 0) return
    const form = new FormData()
    for (const f of Array.from(files)) {
      form.append('file', f)
    }
    try {
      await apiFetch(`/api/files/upload?path=${encodeURIComponent(currentPath)}`, {
        method: 'POST',
        body: form,
      })
      loadDir(currentPath)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed')
    } finally {
      e.target.value = ''
    }
  }

  async function handleCopy(entry: FileEntry) {
    try {
      await apiFetch('/api/files/copy', {
        method: 'POST',
        body: JSON.stringify({ path: entry.path }),
      })
      loadDir(currentPath)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Copy failed')
    }
  }

  async function handleRename() {
    if (!renameTarget || !renameDraft.trim()) return
    try {
      await apiFetch('/api/files/rename', {
        method: 'POST',
        body: JSON.stringify({
          path: renameTarget.path,
          new_name: renameDraft.trim(),
        }),
      })
      setRenameTarget(null)
      loadDir(currentPath)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Rename failed')
    }
  }

  async function handleDelete(entry: FileEntry) {
    try {
      await apiFetch('/api/files', {
        method: 'DELETE',
        body: JSON.stringify({ paths: [entry.path] }),
      })
      loadDir(currentPath)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed')
    }
  }

  async function handleEject(mountPoint: string) {
    try {
      await apiFetch('/api/files/eject', {
        method: 'POST',
        body: JSON.stringify({ mount_point: mountPoint }),
      })
      loadLocations()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Eject failed')
    }
  }

  const breadcrumbs = currentPath.split('/').filter(Boolean)

  return (
    <>
      <div className="fixed inset-0 z-50 flex bg-[#0f172a]">
        <div className="flex w-full h-full bg-[#0f172a]">
          {/* Left Sidebar */}
          <aside className="w-56 shrink-0 border-r border-[#1e293b] p-4 flex flex-col justify-between bg-[#0b1120]">
            <div className="flex flex-col gap-5 overflow-y-auto">
              <div>
                <h3 className="text-base font-bold text-slate-50 px-2.5 mb-3">
                  Files
                </h3>
                <div className="flex flex-col gap-1">
                  {(locations?.shortcuts ?? []).map((loc) => {
                    const active = currentPath === loc.path
                    return (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => loadDir(loc.path)}
                        className={`px-3 py-2 rounded-xl text-left text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#172554] text-blue-400 font-semibold'
                            : 'text-slate-400 hover:text-slate-200 hover:bg-[#111827]'
                        }`}
                      >
                        <ShortcutIcon id={loc.id} />
                        <span className="truncate">{loc.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {(locations?.externals.length ?? 0) > 0 && (
                <div>
                  <div className="text-[11px] font-semibold text-slate-500 px-2.5 mb-2">
                    Location
                  </div>
                  <div className="flex flex-col gap-1">
                    {locations?.externals.map((ext) => (
                      <div
                        key={ext.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl text-xs text-slate-300 hover:bg-[#111827]"
                      >
                        <button
                          type="button"
                          onClick={() => loadDir(ext.path)}
                          className="flex items-center gap-2 truncate text-left flex-1 cursor-pointer"
                        >
                          <Usb className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{ext.label}</span>
                        </button>
                        <button
                          type="button"
                          title="Eject"
                          onClick={() => handleEject(ext.path)}
                          className="text-slate-400 hover:text-slate-100 ml-2 cursor-pointer"
                        >
                          ⏏
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[#1e293b] text-[11px] text-slate-500 px-2 font-mono">
              {locations
                ? `${fmtGB(locations.used_bytes)} / ${fmtGB(locations.total_bytes)} GB used`
                : '--'}
            </div>
          </aside>

          {/* Main Panel */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Top Bar */}
            <div className="px-7 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => loadDir('/')}
                  className="hover:text-blue-400 cursor-pointer shrink-0"
                >
                  Root
                </button>
                {breadcrumbs.map((seg, i) => {
                  const target = '/' + breadcrumbs.slice(0, i + 1).join('/')
                  return (
                    <span key={target} className="flex items-center gap-1.5 shrink-0">
                      <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                      <button
                        type="button"
                        onClick={() => loadDir(target)}
                        className="hover:text-blue-400 cursor-pointer"
                      >
                        {seg}
                      </button>
                    </span>
                  )
                })}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={uploadRef}
                  type="file"
                  multiple
                  onChange={handleUpload}
                  className="hidden"
                />

                <Popover
                  open={createMenuOpen}
                  onClose={() => setCreateMenuOpen(false)}
                  align="right"
                  widthClass="w-44"
                  anchor={
                    <button
                      type="button"
                      onClick={() => setCreateMenuOpen((v) => !v)}
                      className="h-8 px-4 rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Upload or create
                    </button>
                  }
                >
                  <div className="py-1.5 flex flex-col text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setCreateMenuOpen(false)
                        uploadRef.current?.click()
                      }}
                      className="px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] flex items-center gap-2 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5 text-blue-400" />
                      Upload Files
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateMenuOpen(false)
                        setNewFolderMode(true)
                      }}
                      className="px-3.5 py-2 text-left text-slate-200 hover:bg-[#151e32] flex items-center gap-2 cursor-pointer"
                    >
                      <FolderPlus className="h-3.5 w-3.5 text-amber-400" />
                      New Folder
                    </button>
                  </div>
                </Popover>

                <button
                  type="button"
                  title={viewMode === 'grid' ? 'List view' : 'Grid view'}
                  onClick={() =>
                    setViewMode((v) => (v === 'grid' ? 'list' : 'grid'))
                  }
                  className="h-8 w-8 rounded-lg bg-[#1e293b] hover:bg-[#273549] flex items-center justify-center text-slate-300 cursor-pointer"
                >
                  {viewMode === 'grid' ? (
                    <List className="h-4 w-4" />
                  ) : (
                    <LayoutGrid className="h-4 w-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="h-8 w-8 rounded-lg bg-[#1e293b] hover:bg-[#273549] flex items-center justify-center text-slate-300 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Subheader & Selection Actions */}
            <div className="px-7 pb-3 flex items-center justify-between text-xs text-slate-400">
              <span>Total {entries.length} items</span>
              {selected && (
                <div className="flex items-center gap-2">
                  <span className="text-slate-200 font-medium truncate max-w-[160px]">
                    {selected.name}
                  </span>
                  {!selected.is_dir && isEditableTextFile(selected.ext, selected.name) && (
                    <button
                      type="button"
                      onClick={() => setEditingFile(selected)}
                      className="px-2.5 py-1 rounded-lg bg-[#151e32] text-emerald-400 hover:bg-[#1e293b] cursor-pointer"
                    >
                      Edit
                    </button>
                  )}
                  {!selected.is_dir && (
                    <a
                      href={`/api/files/download?path=${encodeURIComponent(selected.path)}`}
                      className="px-2.5 py-1 rounded-lg bg-[#151e32] text-blue-400 hover:bg-[#1e293b]"
                    >
                      Download
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopy(selected)}
                    className="px-2.5 py-1 rounded-lg bg-[#151e32] text-slate-200 hover:bg-[#1e293b] cursor-pointer"
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenameTarget(selected)
                      setRenameDraft(selected.name)
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#151e32] text-slate-200 hover:bg-[#1e293b] cursor-pointer"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(selected)}
                    className="px-2.5 py-1 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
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
                  Save Name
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

            {/* File Grid / List */}
            <div className="flex-1 overflow-y-auto px-7 pb-6">
              {viewMode === 'grid' ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
                  {entries.map((entry) => {
                    const isSel = selected?.path === entry.path
                    return (
                      <button
                        key={entry.path}
                        type="button"
                        onClick={() => setSelected(entry)}
                        onDoubleClick={() => {
                          if (entry.is_dir) loadDir(entry.path)
                          else if (isImageFile(entry.ext)) setPreviewImage(entry)
                          else if (isEditableTextFile(entry.ext, entry.name))
                            setEditingFile(entry)
                        }}
                        className={`rounded-2xl p-3 flex flex-col items-center text-center transition-colors cursor-pointer ${
                          isSel
                            ? 'bg-[#172554]/60 ring-1 ring-[#2563eb]'
                            : 'hover:bg-[#151e32]/70'
                        }`}
                      >
                        <div className="mb-2.5 flex items-center justify-center h-[72px]">
                          {entry.is_dir ? (
                            <FolderGlyph name={entry.name} />
                          ) : (
                            <FileGlyph
                              path={entry.path}
                              name={entry.name}
                              ext={entry.ext}
                            />
                          )}
                        </div>
                        <span className="text-xs font-medium text-slate-100 truncate w-full">
                          {entry.name}
                        </span>
                        <span className="text-[10px] text-slate-500 mt-0.5 font-mono">
                          {entry.is_dir
                            ? `${entry.item_count ?? 0} items`
                            : fmtSize(entry.size)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  {entries.map((entry) => {
                    const isSel = selected?.path === entry.path
                    return (
                      <button
                        key={entry.path}
                        type="button"
                        onClick={() => setSelected(entry)}
                        onDoubleClick={() => {
                          if (entry.is_dir) loadDir(entry.path)
                          else if (isImageFile(entry.ext)) setPreviewImage(entry)
                          else if (isEditableTextFile(entry.ext, entry.name))
                            setEditingFile(entry)
                        }}
                        className={`px-3 py-2 rounded-xl flex items-center justify-between text-xs transition-colors cursor-pointer ${
                          isSel
                            ? 'bg-[#172554]/60 ring-1 ring-[#2563eb]'
                            : 'hover:bg-[#151e32]/70'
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
                            : fmtSize(entry.size)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <CodeEditorModal
        file={editingFile}
        onClose={() => setEditingFile(null)}
        onSaved={() => loadDir(currentPath)}
      />

      {/* Image Lightbox Preview */}
      <Modal
        open={!!previewImage}
        onClose={() => setPreviewImage(null)}
        maxWidthClass="max-w-3xl"
      >
        {previewImage && (
          <div className="p-4 bg-[#0b1120] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-200 truncate">
                {previewImage.name}
              </span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="h-7 w-7 rounded-lg bg-[#1e293b] text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={`/api/files/preview?path=${encodeURIComponent(previewImage.path)}`}
              alt={previewImage.name}
              className="max-h-[70vh] w-full object-contain rounded-xl bg-[#05080f]"
            />
          </div>
        )}
      </Modal>
    </>
  )
}
