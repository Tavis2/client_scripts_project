const demoInfo = $('#demo-info')
const demoProgress = demoInfo.querySelector('progress')
const previewButton = $('#preview')
let previewSession

function startPreview() {
  demoInfo.hidden = false
  const duration = demoProgress.max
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

  const events = []
  function playTrack(notes, instrument) {
    for (const [onset, midi, length] of notes) {
      events.push({ layer: instrument, at: start + onset / 1000, midi, duration: length / 1000 })
    }
  }

  function playHits(onsets, instrument, midi, duration, drop) {
    for (const onset of onsets) {
      events.push({ layer: instrument, at: start + onset / 1000, midi, duration, drop })
    }
  }

  playTrack(transcription.lead, layer('Pixel Rush', {
    volume: 1, attack: 8, sustain: 70, release: 65, depth: 8, mix: 9
  }))
  playTrack(transcription.bass, layer('Riot Maw', {
    volume: -4, sustain: 85, depth: 48, rate: 3.8
  }))
  playTrack(transcription.keys, layer('Ice Drip', {
    volume: -4, release: 155, sustain: 35, mix: 12
  }))
  const kick = layer('Velvet 808', { volume: 5, cut: 2200, sustain: 28, decay: 85 })
  const snare = layer('Scrap Yard', { volume: -4, cut: 7500, sustain: 12, bite: 43 })
  const hat = layer('Scrap Yard', { volume: -12, cut: 10500, sustain: 6, decay: 18 })
  playHits(transcription.kick, kick, 30, 0.14, 4)
  playHits(transcription.snare, snare, 55, 0.09, 1.8)
  playHits(transcription.hat, hat, 79, 0.04, 0)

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
    previewButton.textContent = '■ 0:' + String(Math.ceil(end - now)).padStart(2, '0')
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

