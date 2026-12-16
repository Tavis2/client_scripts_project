// Harmonic amplitudes for one cycle. The fundamental is harmonic 1.
const waveTables = (() => {
  const peak = (n, center, width) => Math.exp(-0.5 * ((n - center) / width) ** 2)
  const recipes = {
    Basic: (n, x) => [0, 1, 14*x/17, 14*x/24, 14*x/35, 14*x/45][n] || 0,
    'Growl': (n, x) => 0.6 / n + peak(n, 5 + 6*x, 1.6) +
      0.82 * peak(n, 11 + 12*x, 2.2) + 0.42 * peak(n, 32, 3),
    Saw: (n, x) => (n % 2 ? 1 : -1) / n ** (1.8 - x),
    Pulse: (n, x) => Math.sin(Math.PI * n * (0.5 - 0.38*x)) / n,
    Triangle: (n, x) => Math.sin(Math.PI * n / 2) / n ** (2.6 - x),
    Sub: (n, x) => [0, 1, 0.48*x, 0.16*x*x][n] || 0,
    Glass: (n, x) => [1, 4, 9, 16, 25].includes(n) ? (1 + x * Math.sqrt(n)) / n : 0,
    Reed: (n, x) => (n % 2 ? 1 : 0.12) * (1/n + peak(n, 6 + 9*x, 2)),
    Brass: (n, x) => 1/n + 0.65 * peak(n, 3 + 6*x, 1.4 + x),
    Hollow: (n, x) => (1 - 0.98 * peak(n, 3 + 5*x, 2)) / n,
    Metal: (n, x) => Math.cos(n*n*0.48) * (1/n + x*peak(n, 21, 7)*0.45),
    Snarl: (n, x) => n === 1 ? 1.6 :
      Math.cos(n * 0.83) * (0.9 / n ** 0.65 + 0.38 * peak(n, 6 + 9*x, 3) +
        0.24 * peak(n, 14 + 19*x, 5))
  }
  const banks = Object.values(recipes).map(recipe =>
    [0, 0.5, 1].map(position =>
      Float32Array.from({ length: 49 }, (_, n) => n ? recipe(n, position) : 0)
    )
  )

  function weights(position) {
    const x = position / 50
    return [Math.max(0, 1-x), 1-Math.abs(1-x), Math.max(0, x-1)]
  }

  // Cache the fifteen display slices. Dragging a control only redraws the paths.
  function paths(index) {
    const bank = banks[index]
    return Array.from({length: 15}, (_, frame) => {
      const mix = weights(frame * 100 / 14)
      const coefficients = bank[0].map((_, n) =>
        bank.reduce((sum, anchor, i) => sum + anchor[n]*mix[i], 0)
      )
      const samples = Array.from({length: 401}, (_, sample) => {
        const phase = sample * Math.PI / 200
        return coefficients.reduce((sum, amplitude, n) =>
          amplitude ? sum + amplitude*Math.sin(phase*n) : sum, 0)
      })
      const scale = 66 / Math.max(...samples.map(Math.abs))
      const path = new Path2D()
      samples.forEach((value, i) => path.lineTo(130 + i*1.675 - frame*8, 84 + frame*6 - value*scale))
      return path
    })
  }
  return { names: Object.keys(recipes), banks, weights, paths }
})()

