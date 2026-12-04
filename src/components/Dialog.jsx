import { useEffect, useId, useRef } from 'react'

/** Small modal dialog with focus handling; Escape cancels. Without onConfirm it only has the cancel button. */
export default function Dialog({ title, children, confirmLabel, cancelLabel, onConfirm, onCancel, className = '' }) {
  const id = useId()
  const confirmRef = useRef(null) // focuses Cancel: the safe choice
  const prevFocus = useRef(null)
  const cancelRef = useRef(onCancel)
  useEffect(() => {
    cancelRef.current = onCancel
  }, [onCancel])

  useEffect(() => {
    prevFocus.current = document.activeElement
    confirmRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') cancelRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (prevFocus.current && prevFocus.current.focus) prevFocus.current.focus()
    }
  }, [])

  const trap = (e) => {
    if (e.key !== 'Tab') return
    const items = e.currentTarget.querySelectorAll('button, a[href]')
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div
        className={`dialog ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={trap}
      >
        <h2 id={`${id}-t`}>{title}</h2>
        <div className="dialog-body">{children}</div>
        <div className="dialog-actions">
          <button type="button" className="btn" ref={confirmRef} onClick={onCancel}>{cancelLabel}</button>
          {onConfirm && <button type="button" className="btn btn-primary" onClick={onConfirm}>{confirmLabel}</button>}
        </div>
      </div>
    </div>
  )
}
