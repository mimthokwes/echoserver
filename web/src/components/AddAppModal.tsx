import { useState, type FormEvent } from 'react'
import { ArrowLeft, X } from 'lucide-react'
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
    <Modal open={open} onClose={onClose} maxWidthClass="max-w-2xl" mobileFullScreen>
      <form
        onSubmit={handleSubmit}
        className="h-full md:h-auto md:max-h-[85vh] flex flex-col bg-[#090d16] md:bg-transparent"
      >
        <div className="px-4 md:px-6 py-3 md:py-4 border-b border-[#1e293b] bg-[#0f172a] md:bg-transparent flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="md:hidden h-11 w-11 shrink-0 rounded-xl border border-[#24324a] bg-[#151e32] flex items-center justify-center text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h3 className="text-sm md:text-base font-semibold text-slate-100 truncate">
                Install / Add App
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                Deploy Compose stack to /DATA/Stacks
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="hidden md:flex h-8 w-8 rounded-lg border border-[#24324a] bg-[#111827] hover:bg-[#1e293b] items-center justify-center text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-4 md:px-6 pt-3 md:pt-4 shrink-0">
          <div className="grid grid-cols-2 md:inline-flex items-center gap-1 rounded-xl border border-[#24324a] bg-[#0b1120] p-1 md:border-0 md:bg-transparent md:p-0 md:gap-2">
            <button
              type="button"
              onClick={() => setMode('form')}
              className={`h-9 md:h-auto md:px-3.5 md:py-1.5 rounded-lg md:rounded-full text-xs font-medium transition-colors cursor-pointer ${
                mode === 'form'
                  ? 'bg-[#151e32] text-white md:bg-[#2563eb]'
                  : 'text-slate-400 hover:text-slate-200 md:bg-[#151e32]'
              }`}
            >
              Quick Form
            </button>
            <button
              type="button"
              onClick={() => setMode('yaml')}
              className={`h-9 md:h-auto md:px-3.5 md:py-1.5 rounded-lg md:rounded-full text-xs font-medium transition-colors cursor-pointer ${
                mode === 'yaml'
                  ? 'bg-[#151e32] text-white md:bg-[#2563eb]'
                  : 'text-slate-400 hover:text-slate-200 md:bg-[#151e32]'
              }`}
            >
              Compose YAML
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 md:px-6 py-4 flex flex-col gap-4">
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

        <div className="px-4 md:px-6 py-3.5 border-t border-[#1e293b] bg-[#0f172a] md:bg-transparent flex justify-end gap-2 shrink-0 pb-[calc(0.875rem+env(safe-area-inset-bottom))] md:pb-3.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="hidden md:inline-flex"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            className="w-full md:w-auto h-11 md:h-8"
            disabled={deploying}
          >
            {deploying ? 'Deploying...' : 'Deploy App'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
