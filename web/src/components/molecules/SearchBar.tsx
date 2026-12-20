import { forwardRef } from 'react'
import { Search } from 'lucide-react'

interface SearchBarProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  shortcutHint?: string
}

export const SearchBar = forwardRef<HTMLInputElement, SearchBarProps>(
  ({ value, onChange, placeholder = 'Search...', shortcutHint = '⌘K' }, ref) => {
    return (
      <div data-surface="interactive" className="relative w-full shrink-0 mb-4 md:mb-5">
        <Search className="h-4 w-4 text-slate-300/80 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          ref={ref}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="h-12 md:h-11 w-full rounded-xl border border-white/15 bg-[#182234]/40 backdrop-blur-[4px] pl-11 pr-4 md:pr-14 text-sm text-slate-100 placeholder:text-slate-300/70 focus:border-[#3b82f6] focus:outline-none"
        />
        {shortcutHint && (
          <kbd className="hidden md:inline-block absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
            {shortcutHint}
          </kbd>
        )}
      </div>
    )
  },
)
SearchBar.displayName = 'SearchBar'
