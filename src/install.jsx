import React, { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
// The browser offers the installation once, early. Keep the offer until someone presses the button.
let offer = null
const changed = new EventTarget()
const tell = (value) => {
  offer = value
  changed.dispatchEvent(new Event('change'))
}
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  tell(e)
})
addEventListener('appinstalled', () => tell(null))
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => {})
const agent = navigator.userAgent,
  apple = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1),
  android = /Android/.test(agent),
  installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
export function InstallApp() {
  const [ready, set] = useState(offer),
    [help, show] = useState(false)
  useEffect(() => {
    const update = () => set(offer)
    update()
    changed.addEventListener('change', update)
    return () => changed.removeEventListener('change', update)
  }, [])
  if (installed() || (!ready && !apple && !android)) return null
  async function install() {
    if (!ready) return show(!help)
    // An offer can be used only once.
    tell(null)
    await ready.prompt()
  }
  return (
    <div className="install">
      <button type="button" onClick={install} aria-expanded={ready ? undefined : help}>
        <Download />
        Install app
      </button>
      {help && !ready && (
        <ol>
          {apple ? (
            <>
              <li>Open this page in Safari.</li>
              <li>Tap the Share button.</li>
              <li>Tap Add to Home Screen, then Add.</li>
            </>
          ) : (
            <>
              <li>Open this page in Chrome.</li>
              <li>Tap the ⋮ menu at the top right.</li>
              <li>Tap Install app or Add to Home screen.</li>
            </>
          )}
        </ol>
      )}
    </div>
  )
}
