export interface FileLocation {
  id: string
  label: string
  path: string
  kind: 'shortcut' | 'external'
  size_label?: string | null
}

export interface LocationsResponse {
  shortcuts: FileLocation[]
  externals: FileLocation[]
  used_bytes: number
  total_bytes: number
}

export interface FileEntry {
  name: string
  path: string
  is_dir: boolean
  size: number
  item_count: number | null
  ext: string
}

export interface ListFilesResponse {
  path: string
  entries: FileEntry[]
}
