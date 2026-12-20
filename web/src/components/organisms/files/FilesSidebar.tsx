import { Download, Film, Folder, HardDrive, Layers, Usb, X } from 'lucide-react'
import type { LocationsResponse } from '../../../types/files'
import { formatGB } from '../../../utils/format'

function ShortcutIcon({ id }: { id: string }) {
  if (id === 'root') return <HardDrive className="h-4 w-4 shrink-0" />
  if (id === 'stacks') return <Layers className="h-4 w-4 shrink-0" />
  if (id === 'downloads') return <Download className="h-4 w-4 shrink-0" />
  if (id === 'media') return <Film className="h-4 w-4 shrink-0" />
  return <Folder className="h-4 w-4 shrink-0" />
}

interface FilesSidebarProps {
  locations: LocationsResponse | null
  currentPath: string
  onNavigate: (path: string) => void
  onEject: (mountPoint: string) => void
  mobileOpen?: boolean
  onMobileClose?: () => void
}

export function FilesSidebar({
  locations,
  currentPath,
  onNavigate,
  onEject,
  mobileOpen = false,
  onMobileClose,
}: FilesSidebarProps) {
  const sidebarBody = (
    <>
      <div className="flex flex-col gap-5 overflow-y-auto">
        <div>
          <div className="flex items-center justify-between px-2.5 mb-3">
            <h3 className="text-lg md:text-base font-bold text-slate-50">
              Files
            </h3>
            {onMobileClose && (
              <button
                type="button"
                aria-label="Close drawer"
                onClick={onMobileClose}
                className="md:hidden h-11 w-11 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="flex flex-col gap-1">
            {(locations?.shortcuts ?? []).map((loc) => {
              const active = currentPath === loc.path
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => {
                    onNavigate(loc.path)
                    onMobileClose?.()
                  }}
                  className={`min-h-[44px] md:min-h-0 px-3 py-2 rounded-xl text-left text-sm md:text-xs flex items-center gap-3 md:gap-2.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#172554] text-blue-400 font-semibold'
                      : 'text-slate-300 md:text-slate-400 hover:text-slate-200 hover:bg-[#111827]'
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
            <div className="text-xs md:text-[11px] font-semibold text-slate-500 px-2.5 mb-2">
              Location
            </div>
            <div className="flex flex-col gap-1">
              {locations?.externals.map((ext) => (
                <div
                  key={ext.id}
                  className="min-h-[44px] md:min-h-0 flex items-center justify-between px-3 py-2 rounded-xl text-sm md:text-xs text-slate-300 hover:bg-[#111827]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(ext.path)
                      onMobileClose?.()
                    }}
                    className="flex items-center gap-2.5 truncate text-left flex-1 cursor-pointer"
                  >
                    <Usb className="h-4 w-4 md:h-3.5 md:w-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{ext.label}</span>
                  </button>
                  <button
                    type="button"
                    title="Eject"
                    onClick={() => onEject(ext.path)}
                    className="h-9 w-9 md:h-auto md:w-auto flex items-center justify-center text-slate-400 hover:text-slate-100 ml-2 cursor-pointer"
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
          ? `${formatGB(locations.used_bytes, 1)} / ${formatGB(locations.total_bytes, 1)} GB used`
          : '--'}
      </div>
    </>
  )

  return (
    <>
      <aside className="hidden md:flex w-56 shrink-0 border-r border-[#1e293b] p-4 flex-col justify-between bg-[#0b1120]">
        {sidebarBody}
      </aside>

      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex bg-black/65 backdrop-blur-[2px]"
          onClick={onMobileClose}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-72 h-full border-r border-[#24324a] bg-[#111827] p-4 flex flex-col justify-between shadow-2xl"
          >
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  )
}
