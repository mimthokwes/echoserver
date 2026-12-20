import { useState } from 'react'

const IMAGE_EXTS = new Set(['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'SVG'])
const TEXT_EXTS = new Set([
  'TXT',
  'MD',
  'LOG',
  'YML',
  'YAML',
  'JSON',
  'JS',
  'JSX',
  'MJS',
  'CJS',
  'TS',
  'TSX',
  'ENV',
  'SH',
  'BASH',
  'RS',
  'PY',
  'GO',
  'TOML',
  'CONF',
  'INI',
  'HTML',
  'CSS',
  'SQL',
  'XML',
  'CSV',
  'C',
  'CPP',
  'H',
])

export function isImageFile(ext: string): boolean {
  return IMAGE_EXTS.has(ext.toUpperCase())
}

export function isEditableTextFile(ext: string, name: string): boolean {
  if (TEXT_EXTS.has(ext.toUpperCase())) return true
  const lower = name.toLowerCase()
  return (
    lower === 'dockerfile' ||
    lower === 'makefile' ||
    lower.startsWith('.env') ||
    lower === '.gitignore'
  )
}

interface FolderGlyphProps {
  name: string
  size?: 'md' | 'sm'
}

export function FolderGlyph({ name, size = 'md' }: FolderGlyphProps) {
  const lower = name.toLowerCase()
  const w = size === 'sm' ? 28 : 76
  const h = size === 'sm' ? 24 : 62

  let emblem: 'cube' | 'docs' | 'down' | 'gallery' | 'play' | 'none' = 'none'
  if (lower === 'stacks' || lower === 'appdata') emblem = 'cube'
  else if (lower === 'documents' || lower === 'docs') emblem = 'docs'
  else if (lower === 'downloads') emblem = 'down'
  else if (lower === 'gallery' || lower === 'photos' || lower === 'pictures')
    emblem = 'gallery'
  else if (lower === 'media' || lower === 'videos') emblem = 'play'

  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 88 70"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 drop-shadow-md"
    >
      <path
        d="M0 7C0 3.134 3.134 0 7 0H28.5C31.2 0 33.67 1.54 34.85 3.96L37 8.4H7C3.134 8.4 0 11.534 0 15.4V7Z"
        fill="#1D4ED8"
      />
      <rect y="8" width="88" height="62" rx="12" fill="#2563EB" />
      {emblem === 'cube' && (
        <g transform="translate(31, 26)" fill="#DBEAFE">
          <path d="M13 1L24 7V19L13 25L2 19V7L13 1Z" opacity="0.9" />
          <path d="M13 13L24 7L13 1L2 7L13 13Z" fill="#FFFFFF" opacity="0.55" />
        </g>
      )}
      {emblem === 'docs' && (
        <g transform="translate(32, 26)" fill="#E0F2FE">
          <rect width="24" height="4" rx="2" />
          <rect y="8" width="24" height="4" rx="2" opacity="0.85" />
          <rect y="16" width="16" height="4" rx="2" opacity="0.7" />
        </g>
      )}
      {emblem === 'down' && (
        <g transform="translate(31, 26)">
          <circle cx="13" cy="13" r="13" fill="#BAE6FD" opacity="0.9" />
          <path
            d="M13 7V18M13 18L8.5 13.5M13 18L17.5 13.5"
            stroke="#1D4ED8"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
      {emblem === 'gallery' && (
        <g transform="translate(30, 27)">
          <rect width="28" height="22" rx="5" fill="#DBEAFE" opacity="0.92" />
          <circle cx="20" cy="7" r="2.5" fill="#2563EB" />
          <path d="M4 18L11 10L16 15L20 12L24 18H4Z" fill="#2563EB" />
        </g>
      )}
      {emblem === 'play' && (
        <g transform="translate(31, 26)">
          <rect width="26" height="22" rx="6" fill="#BFDBFE" opacity="0.92" />
          <path d="M10 6.5L18.5 11L10 15.5V6.5Z" fill="#1D4ED8" />
        </g>
      )}
    </svg>
  )
}

interface FileStyle {
  border: string
  badgeBg: string
  badgeText: string
  label: string
}

function getFileStyle(ext: string): FileStyle {
  const e = ext.toUpperCase()
  if (e === 'JS' || e === 'JSX' || e === 'MJS' || e === 'CJS') {
    return { border: '#F59E0B', badgeBg: '#F59E0B', badgeText: '#090D16', label: e }
  }
  if (e === 'TS' || e === 'TSX') {
    return { border: '#3B82F6', badgeBg: '#3B82F6', badgeText: '#FFFFFF', label: e }
  }
  if (e === 'JSON') {
    return { border: '#10B981', badgeBg: '#10B981', badgeText: '#090D16', label: 'JSON' }
  }
  if (e === 'YML' || e === 'YAML') {
    return { border: '#06B6D4', badgeBg: '#06B6D4', badgeText: '#090D16', label: 'YML' }
  }
  if (e === 'ENV') {
    return { border: '#22C55E', badgeBg: '#22C55E', badgeText: '#090D16', label: 'ENV' }
  }
  if (['SH', 'RS', 'PY', 'GO', 'TOML'].includes(e)) {
    return { border: '#8B5CF6', badgeBg: '#8B5CF6', badgeText: '#FFFFFF', label: e }
  }
  if (isImageFile(e)) {
    return { border: '#EC4899', badgeBg: '#EC4899', badgeText: '#FFFFFF', label: e }
  }
  if (['MP4', 'MKV', 'WEBM', 'MOV', 'AVI'].includes(e)) {
    return { border: '#6366F1', badgeBg: '#6366F1', badgeText: '#FFFFFF', label: e }
  }
  if (['MP3', 'FLAC', 'WAV', 'OGG'].includes(e)) {
    return { border: '#14B8A6', badgeBg: '#14B8A6', badgeText: '#090D16', label: e }
  }
  if (['ZIP', 'GZ', 'TAR', 'RAR', '7Z', 'XZ'].includes(e)) {
    return { border: '#F97316', badgeBg: '#F97316', badgeText: '#090D16', label: e }
  }
  if (e === 'PDF') {
    return { border: '#EF4444', badgeBg: '#EF4444', badgeText: '#FFFFFF', label: 'PDF' }
  }
  return {
    border: '#64748B',
    badgeBg: '#94A3B8',
    badgeText: '#090D16',
    label: (e || 'FILE').slice(0, 4),
  }
}

interface FileGlyphProps {
  path: string
  name: string
  ext: string
  size?: 'md' | 'sm'
}

export function FileGlyph({ path, name, ext, size = 'md' }: FileGlyphProps) {
  const [imgFailed, setImgFailed] = useState(false)
  const style = getFileStyle(ext)
  const isImg = isImageFile(ext) && !imgFailed

  if (size === 'sm') {
    if (isImg) {
      return (
        <img
          src={`/api/files/preview?path=${encodeURIComponent(path)}&thumb=1`}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-7 w-7 rounded-md object-cover border border-[#334155] shrink-0"
        />
      )
    }
    return (
      <span
        className="h-7 w-7 rounded-md flex items-center justify-center text-[9px] font-bold font-mono shrink-0"
        style={{ backgroundColor: style.badgeBg, color: style.badgeText }}
      >
        {style.label.slice(0, 4)}
      </span>
    )
  }

  if (isImg) {
    return (
      <div className="relative h-[68px] w-[76px] rounded-xl overflow-hidden border border-[#334155] bg-[#0b1120] shadow-md">
        <img
          src={`/api/files/preview?path=${encodeURIComponent(path)}&thumb=1`}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    )
  }

  return (
    <div
      className="relative h-[68px] w-[58px] rounded-xl bg-[#151E32] flex items-end justify-center pb-2.5 shadow-md"
      style={{ border: `1px solid ${style.border}` }}
    >
      <div className="absolute top-0 right-0 h-3.5 w-3.5 bg-[#0B1120] rounded-bl-md" />
      <span
        className="px-2 py-0.5 rounded-md text-[10px] font-bold font-mono tracking-tight"
        style={{ backgroundColor: style.badgeBg, color: style.badgeText }}
      >
        {style.label.slice(0, 4)}
      </span>
    </div>
  )
}
