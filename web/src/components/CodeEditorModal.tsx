import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Download, Save, X } from 'lucide-react'
import { apiFetch, ApiError } from '../api/client'
import { Button } from './ui'

interface CodeEditorModalProps {
  file: { path: string; name: string } | null
  onClose: () => void
  onSaved: () => void
}

export function CodeEditorModal({
  file,
  onClose,
  onSaved,
}: CodeEditorModalProps) {
  const queryClient = useQueryClient()
  const [content, setContent] = useState('')
  const [original, setOriginal] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedToast, setSavedToast] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const gutterRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const contentQuery = useQuery({
    queryKey: ['file-content', file?.path ?? ''],
    queryFn: () =>
      apiFetch<{ content: string }>(
        `/api/files/content?path=${encodeURIComponent(file!.path)}`,
      ),
    enabled: Boolean(file),
    staleTime: 0,
  })

  const loading = contentQuery.isFetching && !contentQuery.data
  const error =
    actionError ??
    (contentQuery.error instanceof ApiError
      ? contentQuery.error.message
      : contentQuery.error
        ? 'Failed to load file'
        : null)

  const dirty = content !== original

  useEffect(() => {
    if (!file) return
    setActionError(null)
    setSavedToast(false)
  }, [file])

  useEffect(() => {
    if (contentQuery.data) {
      setContent(contentQuery.data.content)
      setOriginal(contentQuery.data.content)
    }
  }, [contentQuery.data])

  const handleSave = useCallback(async () => {
    if (!file || saving) return
    setSaving(true)
    setActionError(null)
    try {
      await apiFetch('/api/files/content', {
        method: 'PUT',
        body: JSON.stringify({ path: file.path, content }),
      })
      setOriginal(content)
      queryClient.setQueryData(['file-content', file.path], { content })
      setSavedToast(true)
      onSaved()
      setTimeout(() => setSavedToast(false), 2000)
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to save file')
    } finally {
      setSaving(false)
    }
  }, [file, content, saving, onSaved, queryClient])

  useEffect(() => {
    if (!file) return
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        handleSave()
      } else if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [file, handleSave, onClose])

  if (!file) return null

  const lineCount = Math.max(1, content.split('\n').length)
  const segments = file.path.split('/').filter(Boolean)

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-[#0b1120] text-slate-100">
      {/* Header */}
      <div className="px-6 py-3.5 border-b border-[#1e293b] bg-[#0f172a] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h2 className="text-base font-bold text-slate-50">Code editor</h2>
          {dirty && (
            <span className="text-[11px] text-amber-400 font-medium">
              • Unsaved
            </span>
          )}
          {savedToast && (
            <span className="text-[11px] text-emerald-400 font-medium">
              Saved
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={loading || saving || !dirty}
            onClick={handleSave}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save'}
          </Button>
          <a
            href={`/api/files/download?path=${encodeURIComponent(file.path)}`}
            className="h-8 px-3 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </a>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg bg-[#1e293b] hover:bg-[#273549] flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="px-6 py-2.5 border-b border-[#1e293b] bg-[#0b1120] flex items-center gap-1.5 text-xs text-slate-400 font-mono overflow-x-auto">
        {segments.map((seg, i) => (
          <span key={i} className="flex items-center gap-1.5 shrink-0">
            {i > 0 && <ChevronRight className="h-3 w-3 text-slate-600" />}
            <span className={i === segments.length - 1 ? 'text-slate-200 font-medium' : ''}>
              {seg}
            </span>
          </span>
        ))}
      </div>

      {error && (
        <div className="mx-6 mt-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Editor Area */}
      <div className="flex-1 flex min-h-0 bg-[#05080f]">
        {loading ? (
          <div className="p-6 text-xs text-slate-400 font-mono">
            Loading file...
          </div>
        ) : (
          <>
            <div
              ref={gutterRef}
              className="w-14 shrink-0 py-4 pr-3 text-right select-none overflow-hidden font-mono text-xs leading-6 text-slate-600 bg-[#080c14] border-r border-[#1e293b]"
            >
              {Array.from({ length: lineCount }, (_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>
            <textarea
              ref={textareaRef}
              value={content}
              wrap="off"
              spellCheck={false}
              onChange={(e) => setContent(e.target.value)}
              onScroll={(e) => {
                if (gutterRef.current) {
                  gutterRef.current.scrollTop = e.currentTarget.scrollTop
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Tab') {
                  e.preventDefault()
                  const el = e.currentTarget
                  const start = el.selectionStart
                  const end = el.selectionEnd
                  const next = content.slice(0, start) + '  ' + content.slice(end)
                  setContent(next)
                  requestAnimationFrame(() => {
                    el.selectionStart = el.selectionEnd = start + 2
                  })
                }
              }}
              className="flex-1 w-full h-full resize-none whitespace-pre bg-transparent p-4 font-mono text-xs leading-6 text-slate-100 focus:outline-none overflow-auto"
            />
          </>
        )}
      </div>
    </div>
  )
}
