// Ansage am Kundendisplay: Gong + „Nummer 42, bitte abholen".
//
// Stimme: Sind unter /ansage/ Aufnahmen vorhanden (index.json, erzeugt mit
// tools/ansage_erzeugen.py), werden die Zahlen daraus zusammengesetzt – klingt gut und
// läuft offline. Sonst die Sprachausgabe des Browsers (Web Speech API), sonst nur der Gong.
//
// Browser spielen Ton erst nach einer Berührung ab. Der Pi-Kiosk startet Chromium mit
// --autoplay-policy=no-user-gesture-required; an anderen Geräten zeigt das Display einen
// „Ton an"-Knopf, solange der Ton gesperrt ist (tonGesperrt).
import { ref } from 'vue'

const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null
let ctx = null
export const tonGesperrt = ref(false)

function audio() {
  if (!AC) return null
  if (!ctx) {
    try { ctx = new AC() } catch { return null }
  }
  if (ctx.state === 'suspended') {
    const p = ctx.resume && ctx.resume()
    if (p && p.then) p.then(() => { tonGesperrt.value = ctx.state !== 'running' }, () => { tonGesperrt.value = true })
  }
  tonGesperrt.value = ctx.state !== 'running'
  return ctx
}

/** Prüft, ob Ton abgespielt werden darf (setzt tonGesperrt) */
export function tonPruefen() { audio() }

/** Nach einer Berührung aufrufen: entsperrt Web Audio und die Sprachausgabe. */
export function tonFreischalten() {
  const c = audio()
  try {
    // ein stummer Ton zählt als „abgespielt nach Berührung"
    if (c) { const b = c.createBuffer(1, 1, 22050); const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0) }
    if (window.speechSynthesis) window.speechSynthesis.speak(new SpeechSynthesisUtterance(''))
  } catch { /* egal */ }
  setTimeout(() => { tonGesperrt.value = !!c && c.state !== 'running' }, 300)
}

/** Zweiklang-Gong, gibt die Dauer in Sekunden zurück */
function gong(c, t0) {
  const tones = [[784, 0], [587, 0.32]] // g'' → d''
  for (const [f, dt] of tones) {
    const o = c.createOscillator(); const g = c.createGain()
    o.type = 'sine'; o.frequency.value = f
    const t = t0 + dt
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1)
    o.connect(g); g.connect(c.destination)
    o.start(t); o.stop(t + 1.15)
  }
  return 1.2
}

// --- Aufnahmen ---------------------------------------------------------------
let clipsInfo // undefined = noch nicht geladen, null = keine
const puffer = new Map()

async function ladeClipsInfo() {
  if (clipsInfo !== undefined) return clipsInfo
  try {
    const r = await fetch('/ansage/index.json', { cache: 'no-cache' })
    clipsInfo = r.ok ? await r.json() : null
  } catch { clipsInfo = null }
  return clipsInfo
}

function dekodiere(c, data) {
  // Alte WebViews kennen nur die Callback-Form
  return new Promise((resolve, reject) => {
    const p = c.decodeAudioData(data, resolve, reject)
    if (p && p.then) p.then(resolve, reject)
  })
}

async function clip(c, name) {
  if (puffer.has(name)) return puffer.get(name)
  const r = await fetch(`/ansage/${name}.mp3`)
  if (!r.ok) throw new Error(name)
  const buf = await dekodiere(c, await r.arrayBuffer())
  puffer.set(name, buf)
  return buf
}

/** Zahl → Liste von Aufnahmen: 1234 → t1 h2 z34 (bis 9999) */
export function zahlTeile(n) {
  if (!Number.isInteger(n) || n < 1 || n > 9999) return null
  const t = Math.floor(n / 1000), h = Math.floor((n % 1000) / 100), r = n % 100
  const teile = []
  if (t) teile.push(`t${t}`)
  if (h) teile.push(`h${h}`)
  if (r) teile.push(`z${r}`)
  return teile
}

async function sprichClips(c, start, n) {
  const teile = zahlTeile(n)
  if (!teile) return null
  const namen = ['nummer', ...teile, 'abholen']
  const bufs = await Promise.all(namen.map(x => clip(c, x)))
  let t = start
  bufs.forEach((b, i) => {
    const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(t)
    t += b.duration + (i === 0 || i === namen.length - 2 ? 0.12 : 0) // kleine Pause nach „Nummer" und vor „bitte abholen"
  })
  return t - start
}

// --- Browser-Stimme ----------------------------------------------------------
function deutscheStimme() {
  const syn = window.speechSynthesis
  const vs = (syn && syn.getVoices()) || []
  return vs.find(v => /^de[-_]DE/i.test(v.lang) && /google|natural|online/i.test(v.name)) ||
    vs.find(v => /^de/i.test(v.lang)) || null
}

function sprichBrowser(n) {
  const syn = window.speechSynthesis
  if (!syn || typeof SpeechSynthesisUtterance === 'undefined') return Promise.resolve(false)
  return new Promise(resolve => {
    const u = new SpeechSynthesisUtterance(`Nummer ${n}, bitte abholen.`)
    u.lang = 'de-DE'; u.rate = 0.9
    const v = deutscheStimme(); if (v) u.voice = v
    const fertig = () => resolve(true)
    u.onend = fertig; u.onerror = () => resolve(false)
    setTimeout(fertig, 8000) // manche Engines melden nie onend
    syn.speak(u)
  })
}

// --- Warteschlange -----------------------------------------------------------
const schlange = []
let laeuft = false
const pause = (s) => new Promise(r => setTimeout(r, s * 1000))

async function eine(n) {
  const c = audio()
  let rest = 0
  if (c && c.state === 'running') {
    const t0 = c.currentTime + 0.05
    rest = gong(c, t0)
    if (await ladeClipsInfo()) {
      try {
        const d = await sprichClips(c, t0 + rest, n)
        if (d != null) { await pause(rest + d + 0.6); return }
      } catch { /* Aufnahme fehlt → Browser-Stimme */ }
    }
  }
  await pause(rest)
  await sprichBrowser(n)
  await pause(0.6)
}

async function abarbeiten() {
  if (laeuft) return
  laeuft = true
  try {
    while (schlange.length) await eine(schlange.shift())
  } finally { laeuft = false }
}

/** Nummer ansagen (in Reihenfolge, keine doppelten in der Warteschlange) */
export function ansagen(n) {
  if (schlange.includes(n)) return
  if (schlange.length >= 6) schlange.shift() // bei Ansturm nicht ewig hinterherreden
  schlange.push(n)
  abarbeiten()
}

// Stimmenliste lädt in Chrome asynchron
if (typeof window !== 'undefined' && window.speechSynthesis && window.speechSynthesis.getVoices) {
  try { window.speechSynthesis.getVoices() } catch { /* egal */ }
}
