// Vollbild per Knopf – für Tablets, deren Browser kein Vollbild im Menü anbieten.
// Alte WebViews (Chrome 53) kennen nur die webkit-Variante.
import { ref } from 'vue'

const d = typeof document !== 'undefined' ? document : null
const el = d && d.documentElement

export const vollbildMoeglich = !!(el && (el.requestFullscreen || el.webkitRequestFullscreen) &&
  (d.fullscreenEnabled !== false) && (d.webkitFullscreenEnabled !== false))
export const imVollbild = ref(false)

function aktiv() { return !!(d && (d.fullscreenElement || d.webkitFullscreenElement)) }
function pruefen() { imVollbild.value = aktiv() }
if (d) {
  d.addEventListener('fullscreenchange', pruefen)
  d.addEventListener('webkitfullscreenchange', pruefen)
}

export function vollbildUmschalten() {
  try {
    if (!aktiv()) {
      const req = el.requestFullscreen || el.webkitRequestFullscreen
      const p = req && req.call(el)
      if (p && p.catch) p.catch(() => {})
    } else {
      const exit = d.exitFullscreen || d.webkitExitFullscreen
      if (exit) exit.call(d)
    }
  } catch { /* Vollbild nicht erlaubt */ }
  setTimeout(pruefen, 300)
}
