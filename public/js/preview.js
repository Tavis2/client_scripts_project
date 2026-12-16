// Beethoven, Symphony No. 5, first movement, opening motif (Breitkopf & Härtel, 1862).
// The two calls return at half time and in octaves. All layers use Grogolizer.
const previewButton = $('#preview')
let previewSession

function startPreview() {
  const { context, bus, release } = synth.previewBus()
  const beat = 60 / 144
  const start = context.currentTime + 0.08
  const end = start + 15
  const layers = []

  function layer(name, changes) {
    const preset = factoryPresets.find(item => item.name === name)
    const instrument = createSynth({
      bite: 0, drive: 0, vowel: 0, ...preset.params, mix: 0,
      attack: 5, decay: 30, release: 35, ...changes
    }, context, bus)
    layers.push(instrument)
    return instrument
  }

  const bass = layer('Riot Maw', { volume: 0, rate: 4.8, sustain: 90 })
  const reply = layer('Jawbreaker', { volume: 0, rate: 2.4, bite: 65 })
  const sub = layer('Velvet 808', { volume: 4, sustain: 90 })
  const kick = layer('Velvet 808', { volume: 7, cut: 2200, sustain: 28, decay: 85 })
  const clap = layer('Scrap Yard', { volume: -1, cut: 7500, sustain: 12, bite: 43 })
  const tick = layer('Scrap Yard', { volume: -10, cut: 10500, sustain: 6, decay: 18 })
  const events = []
  function note(layer, at, midi, length, drop = 0) {
    events.push({ layer, at: start + at * beat, midi, duration: length * beat, drop })
  }

  for (let bar = 0; bar < 9; bar++) {
    const offset = bar * 4
    const secondCall = bar % 2 === 1
    const repeated = secondCall ? 41 : 43
    const held = secondCall ? 38 : 39
    const lead = secondCall ? reply : bass
    const spacing = bar === 4 || bar === 5 ? 0.75 : 0.5
    for (let i = 0; i < 3; i++) {
      note(lead, offset + i * spacing, repeated, spacing * 0.74)
      note(sub, offset + i * spacing, repeated - 12, spacing * 0.7)
    }
    const tail = (bar === 8 ? 3.78 : 3.94) - 3 * spacing
    note(lead, offset + 3 * spacing, held, tail)
    note(sub, offset + 3 * spacing, held - 12, tail)
    note(kick, offset, 30, 0.32, 4)
    if (bar < 8) note(kick, offset + (secondCall ? 3.25 : 1.5), 30, 0.32, 4)
    note(clap, offset + 2, 55, 0.22, 1.8)
    for (let i = 1; i < 8; i += 2) note(tick, offset + i / 2, 79, 0.09)
  }

  events.sort((a, b) => a.at - b.at)
  bus.gain.setValueAtTime(0.85, start)
  bus.gain.setValueAtTime(0.85, end - 0.1)
  bus.gain.linearRampToValueAtTime(0, end)
  let cursor = 0
  function schedule() {
    const now = context.currentTime
    if (now >= end) return stopPreview()
    while (cursor < events.length && events[cursor].at <= now + 0.18) {
      const event = events[cursor++]
      if (event.at >= now) event.layer.play(null, event.midi, event.at, event.duration, event.drop)
    }
    previewButton.textContent = '■ 0:' + String(Math.min(15, Math.ceil(end - now))).padStart(2, '0')
  }

  previewSession = { context, bus, release, layers, timer: setInterval(schedule, 35) }
  previewButton.setAttribute('aria-pressed', 'true')
  schedule()
}

function stopPreview() {
  if (!previewSession) return
  const { context, bus, release, layers, timer } = previewSession
  previewSession = null
  clearInterval(timer)
  const now = context.currentTime
  bus.gain.cancelScheduledValues(now)
  bus.gain.setTargetAtTime(0, now, 0.006)
  setTimeout(() => {
    bus.disconnect()
    release()
    layers.forEach(instrument => instrument.dispose())
  }, 50)
  previewButton.textContent = '▶ Превью'
  previewButton.setAttribute('aria-pressed', 'false')
}

previewButton.onclick = () => previewSession ? stopPreview() : startPreview()
document.querySelector('nav').addEventListener('click', stopPreview)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopPreview()
})

