<script setup>
import { computed, watch } from 'vue'
import { imVollbild, vollbildMoeglich, vollbildUmschalten as vollbild } from '../vollbild.js'
import { ansagen, tonFreischalten, tonGesperrt, tonPruefen } from '../ansage.js'
import { abholbereit, inZubereitung, karteById, offeneBestellungen, serverNow, state, displayProdukte } from '../store.js'
import { euro } from '../format.js'

const uhr = computed(() => new Date(serverNow()).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }))
const mitPfand = computed(() => displayProdukte.value.some(p => p.pfand_cent))
const bereitAktiv = computed(() => !!state.einstellungen.bereit_aktiv)
// Ohne Bereit-Schritt ist alles Offene „in Zubereitung"
const zubereitung = computed(() => (bereitAktiv.value ? inZubereitung.value : offeneBestellungen.value))
const hell = computed(() => !!state.einstellungen.front_hell)
const ansageAn = computed(() => bereitAktiv.value && !!state.einstellungen.front_ansage)

// Neu abholbereite Nummern ansagen – was beim Öffnen schon dasteht, nicht
let bekannt = null
watch(() => abholbereit.value.map(b => b.id), (ids) => {
  if (!state.loaded) return
  if (bekannt === null) { bekannt = new Set(ids); return }
  const neu = ids.filter(id => !bekannt.has(id))
  bekannt = new Set(ids)
  if (ansageAn.value) neu.forEach(ansagen)
}, { immediate: true })
watch(ansageAn, (an) => { if (an) tonPruefen() }, { immediate: true })

const karteVon = (b) => (b.karte != null && karteById.value.get(b.karte) ? karteById.value.get(b.karte).beschreibung : null)

</script>

<template>
  <main class="front" :class="{ hell }" @dblclick="vollbild" @click="ansageAn && tonGesperrt && tonFreischalten()">
    <button v-if="ansageAn && tonGesperrt" class="front-ton" @click.stop="tonFreischalten">🔊 Ton für Ansagen einschalten</button>
    <header class="front-head">
      <div class="front-brand"><span aria-hidden="true">⚜</span> {{ state.einstellungen.titel }}</div>
      <div class="row" style="gap: 14px">
        <span class="front-dot" :class="{ off: !state.connected }" :title="state.connected ? 'Live' : 'Offline'"></span>
        <span class="front-clock num">{{ uhr }}</span>
        <button v-if="vollbildMoeglich" class="front-exit front-vb" :title="imVollbild ? 'Vollbild beenden' : 'Vollbild'" @click.stop="vollbild">{{ imVollbild ? '⤡' : '⤢' }}</button>
        <router-link to="/" class="front-exit" title="Zurück">×</router-link>
      </div>
    </header>

    <div class="front-body">
      <section class="front-queue">
        <div v-if="bereitAktiv" class="front-ready">
          <h1>Bitte abholen</h1>
          <TransitionGroup v-if="abholbereit.length" tag="div" name="list" class="front-grid">
            <div v-for="b in abholbereit" :key="b.id" class="front-num ready">
              <span class="n">{{ b.id }}</span>
              <span v-if="karteVon(b)" class="k">{{ karteVon(b) }}</span>
            </div>
          </TransitionGroup>
          <p v-else class="front-sub">Gerade nichts abholbereit.</p>
        </div>

        <h1>In Zubereitung</h1>
        <p class="front-sub">Deine Nummer steht auf dem Bon.</p>
        <TransitionGroup v-if="zubereitung.length" tag="div" name="list" class="front-grid">
          <div v-for="b in zubereitung" :key="b.id" class="front-num">
            <span class="n">{{ b.id }}</span>
            <span v-if="karteVon(b)" class="k">{{ karteVon(b) }}</span>
          </div>
        </TransitionGroup>
        <p v-else class="front-empty">Gerade keine Wartezeit – bestell jetzt!</p>
      </section>

      <section class="front-menu">
        <h1>Unser Angebot</h1>
        <ul>
          <li v-for="p in displayProdukte" :key="p.id">
            <div>
              <div class="m-name">{{ p.name }}</div>
              <div v-if="p.beschreibung" class="m-desc">{{ p.beschreibung }}</div>
            </div>
            <div class="m-price num">{{ euro(p.preis_cent) }}<span v-if="p.pfand_cent">*</span></div>
          </li>
        </ul>
        <p v-if="mitPfand" class="m-note">* zzgl. Pfand</p>
      </section>
    </div>
  </main>
</template>

<style>
/* Kundendisplay: dunkel (Standard) oder hell, gut lesbar aus der Entfernung */
.front {
  --f-bg: #0f1115; --f-surface: #1a1d23; --f-text: #f4f2ee; --f-muted: #9aa0a8; --f-accent: #e0394e;
  min-height: 100vh; min-height: var(--vh100, 100vh); background: var(--f-bg); color: var(--f-text);
  display: flex; flex-direction: column;
  padding: 24px;
  padding: clamp(16px, 2.5vw, 40px);
  font-size: 18px;
  font-size: clamp(16px, 1.4vw, 26px);
}
.front.hell {
  --f-bg: #f5f3ee; --f-surface: #ffffff; --f-text: #17181c; --f-muted: #5b616b; --f-accent: #c62839;
}
.front.hell .front-num { border-color: rgba(0,0,0,.09); box-shadow: 0 1px 3px rgba(0,0,0,.06); }
.front.hell .front-ready { background: rgba(31, 140, 64, .08); border-color: #1f8c40; }
.front.hell .front-ready h1 { color: #17703a; }
.front.hell .front-num.ready { background: #1f8c40; border-color: #1f8c40; color: #fff; }
.front.hell .front-num.ready .k { color: #e3f6e9; }
.front.hell .front-menu { box-shadow: 0 1px 3px rgba(0,0,0,.06); }
.front.hell .front-menu li { border-bottom-color: rgba(0,0,0,.09); }
.front-ton {
  position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 10;
  font: inherit; font-weight: 700; padding: .7em 1.2em; border-radius: 999px; border: 0;
  background: var(--f-accent); color: #fff; box-shadow: 0 4px 16px rgba(0,0,0,.3); cursor: pointer;
}
.front-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2.5vh; }
.front-brand { font-weight: 800; font-size: 1.3em; color: var(--f-accent); }
.front-clock { font-size: 1.4em; font-weight: 700; }
.front-dot { width: 12px; height: 12px; border-radius: 50%; background: #3dbb62; }
.front-dot.off { background: #ef5b5b; }
.front-exit { color: var(--f-muted); text-decoration: none; font-size: 1.6em; line-height: 1; opacity: .35; }
.front-exit:hover { opacity: 1; }
.front-vb { background: none; border: 0; padding: 0; font: inherit; font-size: 1.3em; cursor: pointer; }
.front-body { flex: 1; display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 32px; gap: clamp(16px, 3vw, 56px); }
@media (max-width: 800px) { .front-body { grid-template-columns: minmax(0, 1fr); } }
.front h1 { font-size: 2em; color: var(--f-text); }
.front-sub { color: var(--f-muted); margin: .3em 0 1.2em; }
.front-grid { position: relative; display: grid; grid-template-columns: repeat(auto-fill, minmax(6.6em, 1fr)); gap: .7em; }
.front-num {
  background: var(--f-surface); border-radius: 18px;
  padding: .6em .4em; text-align: center;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  border: 1px solid rgba(255,255,255,.07);
}
.front-num .n { font-size: 2.4em; font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; }
.front-num .k { font-size: .75em; color: var(--f-muted); margin-top: .35em; }
.front-ready { background: rgba(61, 187, 98, .12); border: 2px solid #3dbb62; border-radius: 24px; padding: .8em 1em 1em; margin-bottom: 1.4em; }
.front-ready h1 { color: #5fd283; margin-bottom: .5em; }
.front-num.ready { background: #1f6b37; border-color: #3dbb62; animation: ready-pop .6s ease; }
.front-num.ready .k { color: #c9f2d6; }
@keyframes ready-pop { 0% { transform: scale(.8); } 60% { transform: scale(1.08); } 100% { transform: scale(1); } }
.front-empty { font-size: 1.4em; color: var(--f-muted); margin-top: 1em; }
.front-menu { background: var(--f-surface); border-radius: 24px; padding: 1.2em 1.4em; align-self: start; }
.front-menu ul { list-style: none; margin: 1em 0 0; padding: 0; }
.front-menu li { display: flex; justify-content: space-between; align-items: baseline; gap: 1em; padding: .65em 0; border-bottom: 1px solid rgba(255,255,255,.08); }
.front-menu li:last-child { border-bottom: 0; }
.m-name { font-weight: 700; font-size: 1.15em; }
.m-desc { color: var(--f-muted); font-size: .85em; }
.m-price { font-weight: 800; font-size: 1.3em; color: var(--f-accent); white-space: nowrap; }
.m-note { color: var(--f-muted); font-size: .8em; margin-top: .8em; }
</style>
