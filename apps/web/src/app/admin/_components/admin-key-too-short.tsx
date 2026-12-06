import { ADMIN_KEY_TOO_SHORT_TEXT, NEW_ADMIN_KEY_STEPS } from '@/lib/admin-key'

/**
 * Shown on the admin pages instead of "That key did not work" when the key
 * is shorter than the server accepts, with the two commands that make and
 * set a new one.
 */
export function AdminKeyTooShort() {
  return (
    <div role="alert" className="grid gap-2 text-sm">
      <p className="font-semibold text-bad-ink">{ADMIN_KEY_TOO_SHORT_TEXT}</p>
      <ol className="grid gap-2">
        {NEW_ADMIN_KEY_STEPS.map((step, index) => (
          <li key={step.command} className="grid gap-1">
            <span className="text-ink/70">
              {index + 1}. {step.label}
            </span>
            <code className="block select-all whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg bg-ink/5 px-2 py-1.5 font-mono text-[13px]">
              {step.command}
            </code>
          </li>
        ))}
      </ol>
    </div>
  )
}
