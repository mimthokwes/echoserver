import { FolderOpen, LayoutGrid, Server, Settings } from 'lucide-react'

export type MobileTab = 'apps' | 'system' | 'files' | 'settings'

interface MobileBottomNavProps {
  activeTab: MobileTab
  onSelectTab: (tab: MobileTab) => void
}

const NAV_ITEMS: { id: MobileTab; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'apps', label: 'Apps', icon: LayoutGrid },
  { id: 'system', label: 'System', icon: Server },
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'settings', label: 'Settings', icon: Settings },
]

export function MobileBottomNav({ activeTab, onSelectTab }: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#24324a] bg-[#0f172a]/95 backdrop-blur-md px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="flex items-center justify-between gap-2 max-w-md mx-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={`flex-1 min-h-[52px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#2563eb]/15 text-[#60a5fa]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon
                className={active ? 'h-4 w-4 text-[#3b82f6]' : 'h-[18px] w-[18px]'}
                aria-hidden="true"
              />
              {active && (
                <span className="text-[11px] font-semibold leading-none">
                  {item.label}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
