import { useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { apiFetch, ApiError } from '../api/client'
import type { EnvVar, PortMapping, VolumeMapping } from '../types/app'
import { KeyValueEditor } from './molecules/KeyValueEditor'
import { PortMappingEditor } from './molecules/PortMappingEditor'
import { Button, Input, Modal } from './ui'

interface AddAppModalProps {
  open: boolean
  onClose: () => void
  onCreated: () => void
}

const SAMPLE_YAML = `services:
  app:
    image: nginx:alpine
    restart: unless-stopped
    ports:
      - "8081:80"
`

export function AddAppModal({ open, onClose, onCreated }: AddAppModalProps) {
  const [mode, setMode] = useState<'form' | 'yaml'>('form')
  const [name, setName] = useState('')
  const [image, setImage] = useState('')
  const [ports, setPorts] = useState<PortMapping[]>([
    { host: '', container: '', protocol: 'TCP' },
  ])
  const [volumes, setVolumes] = useState<VolumeMapping[]>([
    { host: '', container: '' },
  ])
  const [environment, setEnvironment] = useState<EnvVar[]>([
    { key: '', value: '' },
  ])
  const [yaml, setYaml] = useState(SAMPLE_YAML)
  const [deploying, setDeploying] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setDeploying(true)
    try {
      await apiFetch('/api/apps', {
        method: 'POST',
        body: JSON.stringify(
          mode === 'yaml'
            ? { name, mode: 'yaml', yaml }
            : { name, mode: 'form', image, ports, volumes, environment },
        ),
      })
      setName('')
      setImage('')
      onCreated()
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to deploy app')
    } finally {
      setDeploying(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} maxWidthClass="max-w-2xl">
      <form onSubmit={handleSubmit} className="flex flex-col max-h-[85vh]">
        <div className="px-6 py-4 border-b border-[#1e293b] flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Install / Add App
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Deploy a new Docker Compose stack to /DATA/Stacks
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg border border-[#24324a] bg-[#111827] hover:bg-[#1e293b] flex items-center justify-center text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 pt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('form')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
              mode === 'form'
                ? 'bg-[#2563eb] text-white'
                : 'bg-[#151e32] text-slate-400 hover:text-slate-200'
            }`}
          >
            Quick Form
          </button>
          <button
            type="button"
            onClick={() => setMode('yaml')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
              mode === 'yaml'
                ? 'bg-[#2563eb] text-white'
                : 'bg-[#151e32] text-slate-400 hover:text-slate-200'
            }`}
          >
            Docker Compose YAML
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-4">
          <Input
            label="App / Stack Name"
            placeholder="my-app"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          {mode === 'form' ? (
            <>
              <Input
                label="Docker Image"
                placeholder="nginx:alpine"
                value={image}
                onChange={(e) => setImage(e.target.value)}
                required
              />

              <PortMappingEditor ports={ports} onChange={setPorts} />

              <KeyValueEditor
                title="Volumes"
                leftPlaceholder="Host path"
                rightPlaceholder="Container path"
                items={volumes.map((v) => ({ left: v.host, right: v.container }))}
                onChange={(next) =>
                  setVolumes(next.map((it) => ({ host: it.left, container: it.right })))
                }
              />

              <KeyValueEditor
                title="Environment Variables"
                leftPlaceholder="KEY"
                rightPlaceholder="Value"
                items={environment.map((ev) => ({ left: ev.key, right: ev.value }))}
                onChange={(next) =>
                  setEnvironment(
                    next.map((it) => ({ key: it.left, value: it.right })),
                  )
                }
              />
            </>
          ) : (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-slate-400">
                docker-compose.yml
              </label>
              <textarea
                rows={10}
                value={yaml}
                onChange={(e) => setYaml(e.target.value)}
                className="w-full rounded-xl border border-[#24324a] bg-[#0b1120] p-3 text-xs text-slate-100 font-mono focus:border-[#2563eb] focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-[#1e293b] flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={deploying}>
            {deploying ? 'Deploying...' : 'Deploy App'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
