const $ = selector => document.querySelector(selector)
const settings = {}
const synth = createSynth(settings)
const controls = {}
const specs = [
  ['osc', 'position', 'Позиция', 0, 100, 1, 50, '%'],
  ['osc', 'tune', 'Строй', -100, 100, 1, 0, 'ct'],
  ['filter', 'cut', 'Срез', 20, 20000, 1, 3560, 'Hz'],
  ['filter', 'q', 'Резонанс', 0, 10, .1, 2.5, 'dB'],
  ['master', 'volume', 'Выход', -60, 20, 1, -12, 'dB'],
  ['env', 'attack', 'Attack', 5, 2000, 1, 24, 'ms'],
  ['env', 'decay', 'Decay', 10, 2000, 1, 320, 'ms'],
  ['env', 'sustain', 'Sustain', 0, 100, 1, 70, '%'],
  ['env', 'release', 'Release', 10, 4000, 1, 480, 'ms'],
  ['lfo', 'rate', 'Частота', .1, 15, .1, 2, 'Hz'],
  ['lfo', 'depth', 'Глубина', 0, 100, 1, 20, '%'],
  ['grit', 'drive', 'Drive', 0, 100, 1, 0, '%'],
  ['grit', 'vowel', 'Vowel', 0, 100, 1, 0, '%'],
  ['grit', 'bite', 'Bite', 0, 100, 1, 0, '%'],
  ['delay', 'mix', 'Delay', 0, 50, 1, 20, '%']
]
const canvas = $('canvas')
const ctx = canvas.getContext('2d')
const tableSelector = $('#table')
const pathCache = new Map()
waveTables.names.forEach((name, index) => tableSelector.add(new Option(name, index)))

function draw() {
  const table = settings.table
  if (!pathCache.has(table)) pathCache.set(table, waveTables.paths(table))
  $('#pos').textContent = 'POS  ' + settings.position + '%'
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  pathCache.get(table).forEach((path, i) => {
    const selected = i === Math.round(settings.position * 0.14)
    ctx.lineWidth = selected ? 4 : 1.5
    ctx.strokeStyle = selected ? '#cdffe7' : '#48796e'
    ctx.stroke(path)
  })
}

controls.table = index => {
  settings.table = Number(index)
  tableSelector.value = String(index)
  draw()
  synth.update()
}
settings.table = 0
tableSelector.onchange = () => {
  controls.table(tableSelector.selectedIndex)
  tableSelector.blur()
}
function createControl([group, key, name, min, max, step, value, unit]) {
  const label = document.createElement('div')
  label.className = 'control'
  const slider = ['env', 'delay'].includes(group)
  label.innerHTML = `
    <span class="control-name"></span>
    <span class="control-track"><input type="range"></span>
    <div class="parameter-value">
      <button type="button" class="value-display"></button>
      <input type="text" class="value-editor" inputmode="decimal" hidden>
    </div>
  `
  label.querySelector('.control-name').textContent = name
  const input = label.querySelector('input')
  const wrap = input.parentElement
  const display = label.querySelector('.value-display')
  const editor = label.querySelector('.value-editor')
  input.setAttribute('aria-label', name)
  editor.setAttribute('aria-label', `${name}, ${unit}`)
  display.title = 'Нажмите для ввода значения'
  const logarithmic = key === 'cut'
  Object.assign(input, { min, max, step, value })
  if (slider) input.className = 'slider'
  else wrap.className = 'knob'
  const ratio = v => logarithmic ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min)
  function change(v) {
    input.value = v
    settings[key] = Number(input.value)
    wrap.style.setProperty('--angle', (270 * ratio(settings[key]) - 135) + 'deg')
    const sign = key === 'volume' && settings[key] > 0 ? '+' : ''
    display.textContent = `${sign}${input.value} ${unit}`
    display.setAttribute('aria-label', `${name}: ${display.textContent}. Изменить значение`)
    input.setAttribute('aria-valuetext', display.textContent)
    if (key === 'position') draw()
    synth.update()
  }
  controls[key] = change
  input.oninput = () => change(input.value)
  if (!slider) {
    input.onpointerdown = e => {
      e.preventDefault()
      input.focus()
      input.setPointerCapture(e.pointerId)
      const start = ratio(settings[key])
      input.onpointermove = event => {
        if (!input.hasPointerCapture(event.pointerId)) return
        const part = Math.max(0, Math.min(1, start + (e.clientY - event.clientY) / (event.shiftKey ? 1500 : 150)))
        change(logarithmic ? min * (max / min) ** part : min + part * (max - min))
      }
    }
    input.onwheel = e => {
      if (document.activeElement !== input) return
      e.preventDefault()
      change(settings[key] - Math.sign(e.deltaY) * (logarithmic ? Math.max(1, settings[key] * .05) : step))
    }
  }
  input.ondblclick = () => change(value)
  function startEditing() {
    silence()
    editor.value = input.value
    display.hidden = true
    editor.hidden = false
    editor.focus()
    editor.select()
  }

  function finishEditing(commit, restoreFocus = true) {
    if (editor.hidden) return

    const text = editor.value.trim().replace(',', '.').replace('−', '-')
    if (commit && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) {
      change(Math.min(max, Math.max(min, Number(text))))
    }

    editor.hidden = true
    display.hidden = false
    if (restoreFocus) display.focus()
  }

  display.onclick = startEditing
  editor.onkeydown = event => {
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault()
      finishEditing(event.key === 'Enter')
    }
  }
  editor.onblur = () => finishEditing(true, false)
  $('#' + group).append(label)
  change(value)
}
specs.forEach(createControl)
const labels = 'ZSXDCVGBHNJMQ2W3ER5T6Y7UI'.split('')
const codes = labels.map(c => (Number(c) ? 'Digit' : 'Key') + c)
const held = new Map()
const compactKeyboard = matchMedia('(max-width: 600px)')
let octave = 3
let noticeTimer

function showNotice(message) {
  const notice = $('#status')
  clearTimeout(noticeTimer)
  notice.textContent = message
  notice.classList.add('visible')
  noticeTimer = setTimeout(() => {
    notice.classList.remove('visible')
    notice.textContent = ''
  }, 5000)
}

function displayKeys() {
  document.querySelectorAll('.key').forEach((key, i) => {
    const down = [...held.values()].includes(i)
    key.classList.toggle('down', down)
    key.setAttribute('aria-pressed', down)
  })
  $('#voices').textContent = held.size ? `Голосов · ${held.size}` : ''
  $('#octave').textContent = 'C' + octave + ' – C' + (octave + (compactKeyboard.matches ? 1 : 2))
}
function up(id, quick = false) {
  synth.stop(id, quick)
  held.delete(id)
  displayKeys()
}
function down(id, i) {
  if (held.has(id)) return
  if (held.size >= 4) up(held.keys().next().value, true)
  const midi = (octave + 1) * 12 + i
  synth.play(id, midi)
  held.set(id, i)
  $('#pitch').textContent = noteName(i) + ' · ' + synth.frequency(midi).toFixed(2) + ' Hz'
  displayKeys()
}
function noteName(i) {
  return ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][i % 12] + (octave + Math.floor(i / 12))
}
function silence() { for (const id of held.keys()) up(id, true) }
function layout() {
  let white = 0
  document.querySelectorAll('.key').forEach((key, i) => {
    key.setAttribute('aria-label', noteName(i) + ' ' + labels[i])
    if (key.classList.contains('black')) key.style.left = 100 * white / (compactKeyboard.matches ? 8 : 15) + '%'
    else white++
  })
  displayKeys()
}
labels.forEach((letter, i) => {
  const key = document.createElement('button')
  key.className = noteName(i).includes('♯') ? 'key black' : 'key'
  key.textContent = letter
  key.onpointerdown = e => {
    key.setPointerCapture(e.pointerId)
    down(e.pointerId, i)
  }
  key.onlostpointercapture = key.onpointercancel = key.onpointerup = e => up(e.pointerId)
  key.onkeydown = e => {
    if (['Space', 'Enter'].includes(e.code)) {
      e.preventDefault()
      if (!e.repeat) down(e.code, i)
    }
  }
  $('#keys').append(key)
})
for (const delta of [-1, 1]) $(delta < 0 ? '#minus' : '#plus').onclick = () => {
  silence()
  octave = Math.min(6, Math.max(0, octave + delta))
  layout()
}
layout()
compactKeyboard.addEventListener('change', layout)
window.onkeydown = e => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.repeat) return
  if ($('dialog').open || $('#studio').hidden || e.target.matches('input:not([type=range]),select,textarea,[contenteditable]')) return
  const i = codes.indexOf(e.code)
  if (i >= 0) { e.preventDefault(); down(e.code, i) }
}
window.onkeyup = e => { if (held.has(e.code)) up(e.code) }
window.onblur = silence
document.onvisibilitychange = () => { if (document.hidden) silence() }


