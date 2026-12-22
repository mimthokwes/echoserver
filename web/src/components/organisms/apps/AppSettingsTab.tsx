import type { ComposeServiceConfig } from '../../../types/app'
import { KeyValueEditor } from '../../molecules/KeyValueEditor'
import { PortMappingEditor } from '../../molecules/PortMappingEditor'

interface AppSettingsTabProps {
  service: ComposeServiceConfig
  editable: boolean
  onChange: (updater: (svc: ComposeServiceConfig) => ComposeServiceConfig) => void
}

export function AppSettingsTab({
  service,
  editable,
  onChange,
}: AppSettingsTabProps) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label className="text-xs font-medium text-slate-300">
            Docker Image
          </label>
          {service.image_id && (
            <span
              title="Docker Image ID"
              className="rounded-md border border-[#24324a] bg-[#0b1120] px-2 py-0.5 text-[10px] font-mono text-slate-400"
            >
              {service.image_id}
            </span>
          )}
        </div>
        <input
          type="text"
          disabled={!editable}
          value={service.image}
          onChange={(e) => onChange((s) => ({ ...s, image: e.target.value }))}
          className="h-9 w-full rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-xs text-slate-100 font-mono focus:border-[#2563eb] focus:outline-none disabled:opacity-60"
        />
      </div>

      <PortMappingEditor
        ports={service.ports}
        editable={editable}
        onChange={(ports) => onChange((s) => ({ ...s, ports }))}
      />

      <KeyValueEditor
        title="Volumes"
        leftPlaceholder="Host path"
        rightPlaceholder="Container path"
        editable={editable}
        items={service.volumes.map((v) => ({ left: v.host, right: v.container }))}
        onChange={(next) =>
          onChange((s) => ({
            ...s,
            volumes: next.map((it) => ({ host: it.left, container: it.right })),
          }))
        }
      />

      <KeyValueEditor
        title="Environment Variables"
        leftPlaceholder="KEY"
        rightPlaceholder="Value"
        editable={editable}
        items={service.environment.map((ev) => ({
          left: ev.key,
          right: ev.value,
        }))}
        onChange={(next) =>
          onChange((s) => ({
            ...s,
            environment: next.map((it) => ({
              key: it.left,
              value: it.right,
            })),
          }))
        }
      />
    </div>
  )
}
