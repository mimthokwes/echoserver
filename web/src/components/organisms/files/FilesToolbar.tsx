import { useState } from 'react'
import { FolderPlus, LayoutGrid, List, Menu, Plus, Upload, X } from 'lucide-react'
import { BreadcrumbBar } from '../../molecules/BreadcrumbBar'
import { Popover } from '../../ui'

interface FilesToolbarProps {
  currentPath: string
  dataPath: string
  viewMode: 'grid' | 'list'
  onNavigate: (path: string) => void
  onUploadFilesClick: () => void
  onNewFolderClick: () => void
  onToggleView: () => void
  onOpenDrawer?: () => void
  onClose: () => void
}

export function FilesToolbar({
  currentPath,
  dataPath,
  viewMode,
  onNavigate,
  onUploadFilesClick,
  onNewFolderClick,
  onToggleView,
  onOpenDrawer,
  onClose,
}: FilesToolbarProps) {
  const [createMenuOpen, setCreateMenuOpen] = useState(false)

  return (
    <div className="px-4 md:px-7 py-3 md:py-4 flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
      <div className="flex items-center justify-between gap-2 md:contents">
        <div className="flex items-center gap-2 min-w-0">
          {onOpenDrawer && (
            <button
              type="button"
              aria-label="Open files menu"
              onClick={onOpenDrawer}
              className="md:hidden h-11 w-11 shrink-0 rounded-xl border border-[#24324a] bg-[#151e32] flex items-center justify-center text-slate-200 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
          <div className="hidden md:block min-w-0">
            <BreadcrumbBar
              currentPath={currentPath}
              dataPath={dataPath}
              onNavigate={onNavigate}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 md:order-last">
          <Popover
            open={createMenuOpen}
            onClose={() => setCreateMenuOpen(false)}
            align="right"
            widthClass="w-44"
            anchor={
              <button
                type="button"
                onClick={() => setCreateMenuOpen((v) => !v)}
                className="h-11 md:h-8 px-4 rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
                  onUploadFilesClick()
                }}
                className="px-3.5 py-2.5 md:py-2 text-left text-slate-200 hover:bg-[#151e32] flex items-center gap-2 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5 text-blue-400" />
                Upload Files
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateMenuOpen(false)
                  onNewFolderClick()
                }}
                className="px-3.5 py-2.5 md:py-2 text-left text-slate-200 hover:bg-[#151e32] flex items-center gap-2 cursor-pointer"
              >
                <FolderPlus className="h-3.5 w-3.5 text-amber-400" />
                New Folder
              </button>
            </div>
          </Popover>

          <button
            type="button"
            title={viewMode === 'grid' ? 'List view' : 'Grid view'}
            onClick={onToggleView}
            className="h-11 w-11 md:h-8 md:w-8 rounded-xl md:rounded-lg bg-[#1e293b] hover:bg-[#273549] flex items-center justify-center text-slate-300 cursor-pointer"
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
            aria-label="Close files manager"
            className="h-11 w-11 md:h-8 md:w-8 rounded-xl md:rounded-lg bg-[#1e293b] hover:bg-[#273549] flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="md:hidden">
        <BreadcrumbBar
          currentPath={currentPath}
          dataPath={dataPath}
          onNavigate={onNavigate}
        />
      </div>
    </div>
  )
}
