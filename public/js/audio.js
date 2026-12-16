function createSynth(settings, sharedContext, destination) {
  let context, filter, lfo, depth, echo, master, analyser, samples
  let measuring = false
  let previewCount = 0
  let distortion
  const waves = new Map()
  const voices = new Map()
  const frequency = midi => 440 * 2 ** ((midi - 69) / 12)

  function measure() {
    analyser.getFloatTimeDomainData(samples)
    let peak = 0
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
    $('#level').value = peak
    measuring = previewCount > 0 || voices.size > 0 || peak > 0.0001
    if (measuring) requestAnimationFrame(measure)
  }

  function setup() {
    context = sharedContext || new AudioContext({ latencyHint: 'interactive' })
    filter = context.createBiquadFilter()
    master = context.createGain()
    echo = context.createGain()
    master.gain.value = 10 ** (settings.volume / 20)
    echo.gain.value = settings.mix / 100
    const delay = context.createDelay()
    delay.delayTime.value = 0.28
    const feedback = context.createGain()
    feedback.gain.value = 0.25
    const output = context.createGain()
    filter.connect(output)
    output.connect(master)
    output.connect(delay).connect(echo).connect(master)
    delay.connect(feedback).connect(delay)
    analyser = context.createAnalyser()
    samples = new Float32Array(analyser.fftSize)
    const limiter = context.createWaveShaper()
    limiter.curve = Float32Array.from({ length: 8193 }, (_, i) => {
      const x = i / 4096 - 1
      if (Math.abs(x) <= 0.65) return x
      return Math.sign(x) * (0.65 + 0.28 * Math.tanh((Math.abs(x) - 0.65) / 0.28))
    })
    if (destination) {
      master.connect(destination)
    } else {
      master.connect(context.createDynamicsCompressor()).connect(limiter).connect(analyser).connect(context.destination)
    }
    lfo = context.createOscillator()
    depth = context.createGain()
    lfo.connect(depth).connect(filter.detune)
    distortion = createDistortion(output)
    lfo.start()
    update()
  }

  function smooth(param, value) {
    param.setTargetAtTime(value, context.currentTime, 0.012)
  }

  function createDistortion(output) {
    // Keep the clean fundamental. Only the parallel mid/high path is saturated.
    const highpass = context.createBiquadFilter()
    highpass.type = 'highpass'
    highpass.frequency.value = 145
    const boost = context.createGain()
    const shaper = context.createWaveShaper()
    shaper.curve = Float32Array.from({ length: 4097 }, (_, i) =>
      Math.tanh(3 * (i / 2048 - 1))
    )
    shaper.oversample = '2x'
    const tone = context.createBiquadFilter()
    tone.frequency.value = 6200
    const parallel = context.createGain()
    parallel.gain.value = 0
    filter.connect(highpass).connect(boost).connect(shaper).connect(tone)
    tone.connect(parallel).connect(output)

    // Clip the moving formants a second time, leaving the low end in the dry path.
    const grit = context.createGain()
    const clip = context.createWaveShaper()
    clip.curve = Float32Array.from({ length: 4097 }, (_, i) =>
      Math.max(-1, Math.min(1, (i / 2048 - 1) * 4))
    )
    clip.oversample = '4x'
    const presence = context.createBiquadFilter()
    presence.type = 'peaking'
    presence.frequency.value = 2400
    presence.Q.value = 1.1
    presence.gain.value = 5
    const bite = context.createGain()
    bite.gain.value = 0
    grit.connect(clip).connect(presence).connect(bite).connect(output)
    const edge = context.createGain()
    edge.gain.value = 0.09
    tone.connect(edge).connect(grit)

    // Fixed frequency ranges preserve vowel identity as the keyboard moves.
    const formants = [[570, 245], [1540, 670], [2850, 290]].map(([center, span]) => {
      const band = context.createBiquadFilter()
      band.type = 'bandpass'
      band.frequency.value = center
      band.Q.value = 5
      const motion = context.createGain()
      motion.gain.value = 0
      lfo.connect(motion).connect(band.frequency)
      const level = context.createGain()
      level.gain.value = 0
      tone.connect(band).connect(level).connect(output)
      band.connect(grit)
      return { motion, level, span }
    })

    return () => {
      const drive = settings.drive / 100
      const vowel = settings.vowel / 100
      const amount = settings.bite / 100
      smooth(grit.gain, 0.65 + 4 * amount)
      smooth(bite.gain, 0.23 * amount)
      smooth(boost.gain, 1 + 21 * drive ** 2)
      smooth(parallel.gain, 0.125 * drive * (1 - 0.8 * vowel))
      for (const { motion, level, span } of formants) {
        smooth(motion.gain, span * settings.depth / 100)
        smooth(level.gain, 0.25 * vowel)
      }
    }
  }

  function fadeOut(bank, end) {
    const now = context.currentTime
    bank.output.gain.cancelScheduledValues(now)
    bank.output.gain.setValueAtTime(bank.output.gain.value, now)
    bank.output.gain.linearRampToValueAtTime(0, end)
    for (const source of bank.sources) source.stop(end + 0.005)
    bank.sources[0].onended = () => {
      bank.modulators.forEach(node => lfo.disconnect(node))
      bank.output.disconnect()
    }
  }

  function createBank(voice) {
    const table = settings.table
    if (!waves.has(table)) {
      waves.set(table, waveTables.banks[table].map(coefficients =>
        context.createPeriodicWave(new Float32Array(coefficients.length), coefficients)
      ))
    }
    const output = context.createGain()
    output.connect(voice.env)
    const levels = []
    const modulators = []
    const sources = waves.get(table).map(wave => {
      const source = context.createOscillator()
      source.frequency.value = frequency(voice.midi)
      source.detune.value = settings.tune
      source.setPeriodicWave(wave)
      const level = context.createGain()
      level.gain.value = 0
      levels.push(level.gain)
      source.connect(level).connect(output)
      if (table === 1 || table === 11) {
        const mod = context.createGain()
        mod.gain.value = 0
        lfo.connect(mod).connect(level.gain)
        modulators.push(mod)
      }
      return source
    })
    const now = voice.start ?? context.currentTime
    if (voice.bank) {
      fadeOut(voice.bank, now + 0.025)
      output.gain.setValueAtTime(0, now)
      output.gain.linearRampToValueAtTime(1, now + 0.025)
    }
    sources.forEach(source => source.start(now))
    return { table, sources, levels, output, modulators }
  }

  function tune(voice) {
    if (voice.bank?.table !== settings.table) voice.bank = createBank(voice)
    const bank = voice.bank
    const weights = waveTables.weights(settings.position)
    const amount = bank.modulators.length ? settings.depth / 100 : 0
    bank.sources.forEach((source, i) => {
      smooth(source.detune, settings.tune)
      // Move between the two vowel extremes without changing the played pitch.
      const offset = i === 1 ? 0 : amount / 2
      smooth(bank.levels[i], weights[i] * (1 - amount) + offset)
      if (bank.modulators[i]) smooth(bank.modulators[i].gain, (i - 1) * offset)
    })
  }

  function update() {
    if (!context) return
    smooth(filter.frequency, settings.cut)
    smooth(filter.Q, settings.q)
    smooth(master.gain, 10 ** (settings.volume / 20))
    smooth(echo.gain, settings.mix / 100)
    smooth(lfo.frequency, settings.rate)
    smooth(depth.gain, settings.depth * 12)
    distortion()
    voices.forEach(tune)
  }

  function stop(id, quick = false) {
    const voice = voices.get(id)
    if (!voice) return
    voices.delete(id)
    const now = context.currentTime
    const end = now + (quick ? 0.015 : settings.release / 1000)
    const gain = voice.env.gain
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now)
    else {
      const level = gain.value
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(level, now)
    }
    gain.linearRampToValueAtTime(0, end)
    fadeOut(voice.bank, end + 0.01)
  }

  function play(id, midi, start, duration, pitchDrop = 0) {
    if (!context) setup()
    if (context.state !== 'running') context.resume()
    if (voices.size >= 4) stop(voices.keys().next().value, true)
    const env = context.createGain()
    env.gain.value = 0
    env.connect(filter)
    const voice = { env, midi, start }
    if (duration === undefined) voices.set(id, voice)
    tune(voice)
    const now = start ?? context.currentTime
    const peak = now + settings.attack / 1000
    env.gain.setValueAtTime(0, now)
    env.gain.linearRampToValueAtTime(0.24, peak)
    env.gain.linearRampToValueAtTime(0.24 * settings.sustain / 100, peak + settings.decay / 1000)
    if (duration !== undefined) {
      const end = now + duration
      env.gain.setValueAtTime(0.24 * settings.sustain / 100, end)
      env.gain.linearRampToValueAtTime(0, end + settings.release / 1000)
      for (const source of voice.bank.sources) {
        if (pitchDrop) {
          source.frequency.setValueAtTime(frequency(midi) * pitchDrop, now)
          source.frequency.exponentialRampToValueAtTime(frequency(midi), now + 0.055)
        }
        source.stop(end + settings.release / 1000 + 0.005)
      }
      voice.bank.sources[0].onended = () => {
        voice.bank.modulators.forEach(node => lfo.disconnect(node))
        env.disconnect()
      }
    } else if (!measuring) measure()
  }
  async function recordingOutput() {
    if (!context) setup()
    await context.resume()
    return analyser
  }
  function previewBus() {
    if (!context) setup()
    context.resume()
    const bus = context.createGain()
    bus.connect(master)
    previewCount++
    if (!measuring) measure()
    return { context, bus, release: () => { previewCount-- } }
  }

  function dispose() {
    if (!destination || !context) return
    lfo.stop()
    master.disconnect()
  }

  return { play, stop, update, frequency, recordingOutput, previewBus, dispose }
}



