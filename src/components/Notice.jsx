/**
 * A message with an icon, like the Notice of the app AmbiBack Cam: an error in
 * red with the error icon, anything else in normal text with the info icon.
 * Never colour alone, and never green for success. `role` is passed on
 * (e.g. "alert"); the surrounding live region usually announces it.
 */
export default function Notice({ error = false, role, className = '', children, ...rest }) {
  return (
    <p className={`note ${error ? 'note-error' : 'note-info'} ${className}`.trim()} role={role} {...rest}>
      <svg className="note-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="9" />
        {error ? <path d="M12 7.5v5.5M12 16.5v.01" /> : <path d="M12 11v5.5M12 7.5v.01" />}
      </svg>
      <span>{children}</span>
    </p>
  )
}
