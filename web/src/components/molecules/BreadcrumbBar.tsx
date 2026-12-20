import { ChevronRight } from 'lucide-react'

interface BreadcrumbBarProps {
  currentPath: string
  dataPath: string
  onNavigate: (path: string) => void
}

export function BreadcrumbBar({
  currentPath,
  dataPath,
  onNavigate,
}: BreadcrumbBarProps) {
  const isInDataDir =
    Boolean(dataPath) &&
    dataPath !== '/' &&
    (currentPath === dataPath || currentPath.startsWith(dataPath + '/'))

  const breadcrumbItems: Array<{ label: string; target: string }> = isInDataDir
    ? [
        {
          label: dataPath.split('/').filter(Boolean).pop() ?? 'data',
          target: dataPath,
        },
        ...currentPath
          .slice(dataPath.length)
          .split('/')
          .filter(Boolean)
          .map((seg, i, arr) => ({
            label: seg,
            target: `${dataPath}/${arr.slice(0, i + 1).join('/')}`,
          })),
      ]
    : currentPath
        .split('/')
        .filter(Boolean)
        .map((seg, i, arr) => ({
          label: seg,
          target: '/' + arr.slice(0, i + 1).join('/'),
        }))

  return (
    <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100 overflow-x-auto">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="hover:text-blue-400 cursor-pointer shrink-0"
      >
        Root
      </button>
      {breadcrumbItems.map(({ label, target }) => (
        <span key={target} className="flex items-center gap-1.5 shrink-0">
          <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
          <button
            type="button"
            onClick={() => onNavigate(target)}
            className="hover:text-blue-400 cursor-pointer"
          >
            {label}
          </button>
        </span>
      ))}
    </div>
  )
}
