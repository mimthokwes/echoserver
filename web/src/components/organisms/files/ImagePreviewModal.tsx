import { X } from 'lucide-react'
import type { FileEntry } from '../../../types/files'
import { Modal } from '../../ui'

interface ImagePreviewModalProps {
  image: FileEntry | null
  onClose: () => void
}

export function ImagePreviewModal({ image, onClose }: ImagePreviewModalProps) {
  return (
    <Modal open={!!image} onClose={onClose} maxWidthClass="max-w-3xl">
      {image && (
        <div className="p-4 bg-[#0b1120] flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-200 truncate">
              {image.name}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="h-7 w-7 rounded-lg bg-[#1e293b] text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <img
            src={`/api/files/preview?path=${encodeURIComponent(image.path)}`}
            alt={image.name}
            className="max-h-[70vh] w-full object-contain rounded-xl bg-[#05080f]"
          />
        </div>
      )}
    </Modal>
  )
}
