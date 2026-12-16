{
  const button = $('#metronome')
  const input = $('#metronome-bpm')
  let bpm = Number(input.defaultValue)
  let playback

  function scheduleClick(context, output, at) {
    const oscillator = context.createOscillator()
    const envelope = context.createGain()
    oscillator.frequency.value = 1200
    envelope.gain.setValueAtTime(0, at)
    envelope.gain.linearRampToValueAtTime(0.16, at + 0.002)
    envelope.gain.exponentialRampToValueAtTime(0.001, at + 0.035)
    oscillator.connect(envelope).connect(output)
    oscillator.start(at)
    oscillator.stop(at + 0.04)
  }

  function start() {
    const { context, bus, release } = synth.previewBus()
    let nextBeat = context.currentTime + 0.015
    function schedule() {
      const now = context.currentTime
      if (nextBeat < now) nextBeat = now + 0.015
      while (nextBeat < now + 0.1) {
        scheduleClick(context, bus, nextBeat)
        nextBeat += 60 / bpm
      }
    }

    playback = { bus, release, timer: setInterval(schedule, 25) }
    button.setAttribute('aria-pressed', 'true')
    schedule()
  }

  function stop() {
    if (!playback) return
    clearInterval(playback.timer)
    playback.bus.disconnect()
    playback.release()
    playback = undefined
    button.setAttribute('aria-pressed', 'false')
  }

  input.addEventListener('change', () => {
    if (Number.isFinite(input.valueAsNumber)) {
      bpm = Math.min(Number(input.max), Math.max(Number(input.min), Math.round(input.valueAsNumber)))
    }
    input.value = bpm
    if (playback) {
      stop()
      start()
    }
  })
  button.addEventListener('click', () => playback ? stop() : start())
  document.querySelector('nav').addEventListener('click', stop)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
  })
}
