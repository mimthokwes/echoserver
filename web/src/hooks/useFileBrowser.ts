import { useCallback, useEffect, useState } from 'react'
import { apiFetch, ApiError } from '../api/client'
import type {
  FileEntry,
  ListFilesResponse,
  LocationsResponse,
} from '../types/files'

export function useFileBrowser(open: boolean) {
  const [locations, setLocations] = useState<LocationsResponse | null>(null)
  const [currentPath, setCurrentPath] = useState('')
  const [entries, setEntries] = useState<FileEntry[]>([])
  const [selected, setSelected] = useState<FileEntry | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadDir = useCallback(async (path?: string) => {
    setError(null)
    setSelected(null)
    try {
      const q = path ? `?path=${encodeURIComponent(path)}` : ''
      const res = await apiFetch<ListFilesResponse>(`/api/files${q}`)
      setCurrentPath(res.path)
      setEntries(res.entries)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to load directory',
      )
    }
  }, [])

  const loadLocations = useCallback(() => {
    apiFetch<LocationsResponse>('/api/files/locations')
      .then(setLocations)
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!open) return
    loadLocations()
    loadDir()
  }, [open, loadLocations, loadDir])

  const createFolder = useCallback(
    async (name: string) => {
      try {
        await apiFetch('/api/files/folder', {
          method: 'POST',
          body: JSON.stringify({ parent: currentPath, name }),
        })
        await loadDir(currentPath)
        return true
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : 'Failed to create folder',
        )
        return false
      }
    },
    [currentPath, loadDir],
  )

  const createFile = useCallback(
    async (name: string): Promise<FileEntry | null> => {
      try {
        const created = await apiFetch<{ path: string; name: string }>(
          '/api/files/file',
          {
            method: 'POST',
            body: JSON.stringify({ parent: currentPath, name }),
          },
        )
        await loadDir(currentPath)
        return {
          name: created.name,
          path: created.path,
          is_dir: false,
          size: 0,
          item_count: null,
          ext: name.split('.').pop()?.toUpperCase() ?? 'TXT',
        }
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : 'Failed to create file',
        )
        return null
      }
    },
    [currentPath, loadDir],
  )

  const uploadFiles = useCallback(
    async (files: FileList) => {
      const form = new FormData()
      for (const f of Array.from(files)) {
        form.append('file', f)
      }
      try {
        await apiFetch(
          `/api/files/upload?path=${encodeURIComponent(currentPath)}`,
          { method: 'POST', body: form },
        )
        await loadDir(currentPath)
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Upload failed')
      }
    },
    [currentPath, loadDir],
  )

  const copyEntry = useCallback(
    async (entry: FileEntry) => {
      try {
        await apiFetch('/api/files/copy', {
          method: 'POST',
          body: JSON.stringify({ path: entry.path }),
        })
        await loadDir(currentPath)
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Copy failed')
      }
    },
    [currentPath, loadDir],
  )

  const renameEntry = useCallback(
    async (entry: FileEntry, newName: string) => {
      try {
        await apiFetch('/api/files/rename', {
          method: 'POST',
          body: JSON.stringify({ path: entry.path, new_name: newName }),
        })
        await loadDir(currentPath)
        return true
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Rename failed')
        return false
      }
    },
    [currentPath, loadDir],
  )

  const deleteEntry = useCallback(
    async (entry: FileEntry) => {
      try {
        await apiFetch('/api/files', {
          method: 'DELETE',
          body: JSON.stringify({ paths: [entry.path] }),
        })
        await loadDir(currentPath)
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Delete failed')
      }
    },
    [currentPath, loadDir],
  )

  const ejectExternal = useCallback(
    async (mountPoint: string) => {
      try {
        await apiFetch('/api/files/eject', {
          method: 'POST',
          body: JSON.stringify({ mount_point: mountPoint }),
        })
        loadLocations()
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Eject failed')
      }
    },
    [loadLocations],
  )

  return {
    locations,
    currentPath,
    entries,
    selected,
    setSelected,
    error,
    loadDir,
    createFolder,
    createFile,
    uploadFiles,
    copyEntry,
    renameEntry,
    deleteEntry,
    ejectExternal,
  }
}
