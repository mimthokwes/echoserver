import { useCallback, useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, ApiError } from '../api/client'
import type {
  FileEntry,
  ListFilesResponse,
  LocationsResponse,
} from '../types/files'

export function useFileBrowser(open: boolean) {
  const queryClient = useQueryClient()
  const [requestedPath, setRequestedPath] = useState('')
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(
    () => new Set(),
  )
  const [anchorIndex, setAnchorIndex] = useState<number | null>(null)
  const [focusIndex, setFocusIndex] = useState<number | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const locationsQuery = useQuery({
    queryKey: ['files-locations'],
    queryFn: () => apiFetch<LocationsResponse>('/api/files/locations'),
    enabled: open,
    staleTime: 15_000,
  })

  const filesQuery = useQuery({
    queryKey: ['files', requestedPath],
    queryFn: () => {
      const q = requestedPath
        ? `?path=${encodeURIComponent(requestedPath)}`
        : ''
      return apiFetch<ListFilesResponse>(`/api/files${q}`)
    },
    enabled: open,
    staleTime: 5_000,
    placeholderData: (prev) => prev,
  })

  const currentPath = filesQuery.data?.path ?? requestedPath
  const entries = filesQuery.data?.entries ?? []
  const error =
    actionError ??
    (filesQuery.error instanceof ApiError
      ? filesQuery.error.message
      : filesQuery.error
        ? 'Failed to load directory'
        : null)

  const clearSelection = useCallback(() => {
    setSelectedPaths(new Set())
    setAnchorIndex(null)
    setFocusIndex(null)
  }, [])

  useEffect(() => {
    if (!open) {
      clearSelection()
      setActionError(null)
    }
  }, [open, clearSelection])

  const loadDir = useCallback(
    async (path?: string) => {
      setActionError(null)
      clearSelection()
      const nextPath = path ?? ''
      if (nextPath === requestedPath) {
        await queryClient.invalidateQueries({ queryKey: ['files', nextPath] })
      } else {
        setRequestedPath(nextPath)
      }
    },
    [queryClient, requestedPath, clearSelection],
  )

  const invalidateCurrentDir = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['files', requestedPath] }),
      currentPath !== requestedPath
        ? queryClient.invalidateQueries({ queryKey: ['files', currentPath] })
        : Promise.resolve(),
    ])
  }, [queryClient, requestedPath, currentPath])

  const createFolder = useCallback(
    async (name: string) => {
      setActionError(null)
      try {
        await apiFetch('/api/files/folder', {
          method: 'POST',
          body: JSON.stringify({ parent: currentPath, name }),
        })
        await invalidateCurrentDir()
        return true
      } catch (err) {
        setActionError(
          err instanceof ApiError ? err.message : 'Failed to create folder',
        )
        return false
      }
    },
    [currentPath, invalidateCurrentDir],
  )

  const createFile = useCallback(
    async (name: string): Promise<FileEntry | null> => {
      setActionError(null)
      try {
        const created = await apiFetch<{ path: string; name: string }>(
          '/api/files/file',
          {
            method: 'POST',
            body: JSON.stringify({ parent: currentPath, name }),
          },
        )
        await invalidateCurrentDir()
        return {
          name: created.name,
          path: created.path,
          is_dir: false,
          size: 0,
          item_count: null,
          ext: name.split('.').pop()?.toUpperCase() ?? 'TXT',
        }
      } catch (err) {
        setActionError(
          err instanceof ApiError ? err.message : 'Failed to create file',
        )
        return null
      }
    },
    [currentPath, invalidateCurrentDir],
  )

  const uploadFiles = useCallback(
    async (files: FileList) => {
      setActionError(null)
      const form = new FormData()
      for (const f of Array.from(files)) {
        form.append('file', f)
      }
      try {
        await apiFetch(
          `/api/files/upload?path=${encodeURIComponent(currentPath)}`,
          { method: 'POST', body: form },
        )
        await invalidateCurrentDir()
      } catch (err) {
        setActionError(err instanceof ApiError ? err.message : 'Upload failed')
      }
    },
    [currentPath, invalidateCurrentDir],
  )

  const copyEntry = useCallback(
    async (entry: FileEntry) => {
      setActionError(null)
      try {
        await apiFetch('/api/files/copy', {
          method: 'POST',
          body: JSON.stringify({ path: entry.path }),
        })
        await invalidateCurrentDir()
      } catch (err) {
        setActionError(err instanceof ApiError ? err.message : 'Copy failed')
      }
    },
    [invalidateCurrentDir],
  )

  const renameEntry = useCallback(
    async (entry: FileEntry, newName: string) => {
      setActionError(null)
      try {
        await apiFetch('/api/files/rename', {
          method: 'POST',
          body: JSON.stringify({ path: entry.path, new_name: newName }),
        })
        await invalidateCurrentDir()
        return true
      } catch (err) {
        setActionError(err instanceof ApiError ? err.message : 'Rename failed')
        return false
      }
    },
    [invalidateCurrentDir],
  )

  const selectEntry = useCallback(
    (index: number, opts?: { shift?: boolean; ctrl?: boolean }) => {
      const target = entries[index]
      if (!target) return

      if (opts?.shift) {
        const anchor = anchorIndex ?? 0
        const start = Math.min(anchor, index)
        const end = Math.max(anchor, index)
        const next = new Set<string>()
        for (let i = start; i <= end; i++) {
          if (entries[i]) next.add(entries[i].path)
        }
        setSelectedPaths(next)
        if (anchorIndex === null) setAnchorIndex(anchor)
        setFocusIndex(index)
        return
      }

      if (opts?.ctrl) {
        setSelectedPaths((prev) => {
          const next = new Set(prev)
          if (next.has(target.path)) next.delete(target.path)
          else next.add(target.path)
          return next
        })
        setAnchorIndex(index)
        setFocusIndex(index)
        return
      }

      setSelectedPaths(new Set([target.path]))
      setAnchorIndex(index)
      setFocusIndex(index)
    },
    [entries, anchorIndex],
  )

  const selectRangeTo = useCallback(
    (index: number, extend: boolean) => {
      if (entries.length === 0) return
      const clamped = Math.max(0, Math.min(entries.length - 1, index))
      if (extend) {
        const anchor = anchorIndex ?? 0
        const start = Math.min(anchor, clamped)
        const end = Math.max(anchor, clamped)
        const next = new Set<string>()
        for (let i = start; i <= end; i++) {
          if (entries[i]) next.add(entries[i].path)
        }
        setSelectedPaths(next)
        if (anchorIndex === null) setAnchorIndex(anchor)
        setFocusIndex(clamped)
      } else {
        setSelectedPaths(new Set([entries[clamped].path]))
        setAnchorIndex(clamped)
        setFocusIndex(clamped)
      }
    },
    [entries, anchorIndex],
  )

  const selectAll = useCallback(() => {
    if (entries.length === 0) return
    setSelectedPaths(new Set(entries.map((e) => e.path)))
    setAnchorIndex(0)
    setFocusIndex(entries.length - 1)
  }, [entries])

  const setSingleSelection = useCallback(
    (entry: FileEntry) => {
      const idx = entries.findIndex((e) => e.path === entry.path)
      setSelectedPaths(new Set([entry.path]))
      setAnchorIndex(idx >= 0 ? idx : null)
      setFocusIndex(idx >= 0 ? idx : null)
    },
    [entries],
  )

  const deleteEntries = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return false
      setActionError(null)
      try {
        await apiFetch('/api/files', {
          method: 'DELETE',
          body: JSON.stringify({ paths }),
        })
        clearSelection()
        await invalidateCurrentDir()
        return true
      } catch (err) {
        setActionError(err instanceof ApiError ? err.message : 'Delete failed')
        return false
      }
    },
    [clearSelection, invalidateCurrentDir],
  )

  const deleteEntry = useCallback(
    async (entry: FileEntry) => {
      await deleteEntries([entry.path])
    },
    [deleteEntries],
  )

  const ejectExternal = useCallback(
    async (mountPoint: string) => {
      setActionError(null)
      try {
        await apiFetch('/api/files/eject', {
          method: 'POST',
          body: JSON.stringify({ mount_point: mountPoint }),
        })
        await queryClient.invalidateQueries({ queryKey: ['files-locations'] })
      } catch (err) {
        setActionError(err instanceof ApiError ? err.message : 'Eject failed')
      }
    },
    [queryClient],
  )

  return {
    locations: locationsQuery.data ?? null,
    currentPath,
    entries,
    selectedPaths,
    focusIndex,
    selectEntry,
    selectRangeTo,
    selectAll,
    clearSelection,
    setSingleSelection,
    error,
    loadDir,
    createFolder,
    createFile,
    uploadFiles,
    copyEntry,
    renameEntry,
    deleteEntry,
    deleteEntries,
    ejectExternal,
  }
}
