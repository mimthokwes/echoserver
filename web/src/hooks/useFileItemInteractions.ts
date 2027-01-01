import { useRef, type MouseEvent } from 'react'

interface UseFileItemInteractionsOptions {
  selectionMode: boolean
  onSelect: (e: MouseEvent) => void
  onOpen: () => void
  onContextMenu: (e: MouseEvent) => void
  onLongPress?: () => void
}

function isTouchInteraction(e: MouseEvent): boolean {
  const native = e.nativeEvent as globalThis.MouseEvent & {
    pointerType?: string
  }
  if (native.pointerType) {
    return native.pointerType === 'touch' || native.pointerType === 'pen'
  }
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse)').matches === true
  )
}

/**
 * Shared pointer/touch interaction handlers for file manager items.
 * Touch taps open directly unless selection mode is active; mouse clicks select
 * and double-clicks open. Long-press enters selection mode on touch devices.
 */
export function useFileItemInteractions({
  selectionMode,
  onSelect,
  onOpen,
  onContextMenu,
  onLongPress,
}: UseFileItemInteractionsOptions) {
  const pressTimerRef = useRef<number | null>(null)
  const longPressedRef = useRef(false)

  function clearPressTimer() {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current)
      pressTimerRef.current = null
    }
  }

  return {
    onClick: (e: MouseEvent) => {
      e.stopPropagation()
      if (longPressedRef.current) {
        longPressedRef.current = false
        return
      }
      if (isTouchInteraction(e) && !selectionMode) {
        onOpen()
        return
      }
      onSelect(e)
    },
    onDoubleClick: (e: MouseEvent) => {
      e.stopPropagation()
      if (isTouchInteraction(e)) return
      onOpen()
    },
    onContextMenu,
    onTouchStart: () => {
      if (!onLongPress) return
      longPressedRef.current = false
      clearPressTimer()
      pressTimerRef.current = window.setTimeout(() => {
        longPressedRef.current = true
        onLongPress()
      }, 450)
    },
    onTouchMove: clearPressTimer,
    onTouchEnd: clearPressTimer,
    onTouchCancel: clearPressTimer,
  }
}
