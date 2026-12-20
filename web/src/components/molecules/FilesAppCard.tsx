import { FilesAppLogo } from '../FilesAppLogo'

interface FilesAppCardProps {
  onClick: () => void
}

export function FilesAppCard({ onClick }: FilesAppCardProps) {
  return (
    <div
      data-surface="interactive"
      onClick={onClick}
      className="group relative rounded-2xl border border-white/15 bg-[#1e293b]/35 backdrop-blur-[4px] hover:border-white/25 hover:bg-[#1e293b]/50 p-4 md:p-6 flex flex-col items-center justify-center min-h-[184px] sm:min-h-[196px] md:min-h-[200px] transition-colors cursor-pointer"
    >
      <FilesAppLogo size={60} className="shadow-lg" />
      <span className="mt-4 text-sm font-medium text-slate-100">Files</span>
    </div>
  )
}
