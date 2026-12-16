const previewScore = [
  { bass: 45, chord: [57, 60, 64], melody: [[0.5, 76, 0.5], [1, 72, 0.75], [2, 69, 0.5], [2.75, 74, 0.75]] },
  { bass: 41, chord: [57, 60, 65], melody: [[0, 77, 1], [1.5, 76, 0.5], [2, 72, 0.75], [3, 69, 0.5]] },
  { bass: 48, chord: [55, 60, 64], melody: [[0.5, 72, 0.5], [1.25, 76, 0.5], [2, 79, 1.25]] },
  { bass: 43, chord: [55, 59, 62], melody: [[0, 74, 0.75], [1, 71, 0.75], [2.5, 67, 1]] },
  { bass: 45, chord: [57, 60, 64], melody: [[0, 81, 0.75], [1, 76, 0.5], [1.75, 72, 0.5], [2.5, 76, 1]] },
  { bass: 41, chord: [57, 60, 65], melody: [[0, 77, 0.75], [1, 81, 0.5], [1.75, 84, 0.5], [2.5, 81, 1]] },
  { bass: 43, chord: [55, 59, 62], melody: [[0, 79, 0.5], [0.75, 74, 0.5], [1.5, 71, 0.75], [2.75, 74, 0.75]] },
  { bass: 45, chord: [57, 60, 64], melody: [[0, 76, 0.75], [1, 72, 0.5], [1.75, 69, 1.9]] }
]

const demoInfo = $('#demo-info')
const demoProgress = demoInfo.querySelector('progress')
const previewButton = $('#preview')
let previewSession

function startPreview() {
  demoInfo.hidden = false
  const beat = 60 / 128
  const duration = previewScore.length * 4 * beat
  demoProgress.max = duration
  const { context, bus, release } = synth.previewBus()
  const start = context.currentTime + 0.08
  const end = start + duration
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

  const chime = layer('Ice Drip', { volume: 1, decay: 145, sustain: 43, release: 160, mix: 19 })
  const lead = layer('Pixel Rush', { volume: -4, sustain: 61, cut: 3400 })
  const chords = layer('Night Bus', { volume: -15, attack: 35, sustain: 73, release: 160 })
  const bass = layer('Acid Chrome', { volume: -8, depth: 19, cut: 1200, sustain: 65 })
  const sub = layer('Velvet 808', { volume: 4, sustain: 90 })
  const kick = layer('Velvet 808', { volume: 7, cut: 2200, sustain: 28, decay: 85 })
  const clap = layer('Scrap Yard', { volume: -1, cut: 7500, sustain: 12, bite: 43 })
  const tick = layer('Scrap Yard', { volume: -10, cut: 10500, sustain: 6, decay: 18 })
  const events = []

  function note(layer, at, midi, length, drop = 0) {
    events.push({ layer, at: start + at * beat, midi, duration: length * beat, drop })
  }

  previewScore.forEach(({ bass: root, chord, melody }, bar) => {
    const offset = bar * 4
    const fullArrangement = bar >= 4
    for (const [at, midi, length] of melody) {
      note(chime, offset + at, midi, length)
      if (fullArrangement) note(lead, offset + at, midi - 12, length)
    }

    for (const midi of chord) {
      note(chords, offset, midi, 1.35)
      note(chords, offset + 2.5, midi, 1)
    }
    note(sub, offset, root - 12, 1.35)
    note(sub, offset + 2, root - 12, 1.6)
    if (fullArrangement) {
      for (const at of [0.5, 1.5, 2.5, 3.25]) {
        note(bass, offset + at, root, 0.38)
      }
    }

    for (let beatInBar = 0; beatInBar < 4; beatInBar++) {
      note(kick, offset + beatInBar, 30, 0.3, 4)
      note(tick, offset + beatInBar + 0.5, 79, 0.12)
    }
    note(clap, offset + 1, 55, 0.22, 1.8)
    note(clap, offset + 3, 55, 0.22, 1.8)
  })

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
    demoProgress.value = Math.max(0, now - start)
    previewButton.textContent = '■ 0:' + String(Math.min(Math.ceil(duration), Math.ceil(end - now))).padStart(2, '0')
  }

  previewSession = { context, bus, release, layers, timer: setInterval(schedule, 35) }
  previewButton.setAttribute('aria-pressed', 'true')
  schedule()
}

function stopPreview() {
  if (!previewSession) return
  const { context, bus, release, layers, timer } = previewSession
  demoInfo.hidden = true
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

