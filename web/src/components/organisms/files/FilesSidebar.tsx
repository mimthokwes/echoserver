import { Download, Film, Folder, HardDrive, Layers, Usb } from 'lucide-react'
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
}

export function FilesSidebar({
  locations,
  currentPath,
  onNavigate,
  onEject,
}: FilesSidebarProps) {
  return (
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
                  onClick={() => onNavigate(loc.path)}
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
                    onClick={() => onNavigate(ext.path)}
                    className="flex items-center gap-2 truncate text-left flex-1 cursor-pointer"
                  >
                    <Usb className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{ext.label}</span>
                  </button>
                  <button
                    type="button"
                    title="Eject"
                    onClick={() => onEject(ext.path)}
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
          ? `${formatGB(locations.used_bytes, 1)} / ${formatGB(locations.total_bytes, 1)} GB used`
          : '--'}
      </div>
    </aside>
  )
}
