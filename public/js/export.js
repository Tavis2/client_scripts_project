const recorder = $('#record')
const downloads = $('#downloads')
const audioButtons = [$('#wav'), $('#mp3')]
let workletReady = false
let activeCapture
let take

function download(blob, name) {
  const link = document.createElement('a')
  link.download = name.replace(/[\\/:*?"<>|]/g, '_')
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

function timeLabel(seconds) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

function stopCapture() {
  if (!activeCapture || recorder.disabled) return
  recorder.disabled = true
  activeCapture.port.postMessage('stop')
}

async function startCapture() {
  recorder.disabled = true
  try {
    const source = await synth.recordingOutput()
    const context = source.context
    if (!workletReady) {
      await context.audioWorklet.addModule('capture.js')
      workletReady = true
    }
    const node = new AudioWorkletNode(context, 'grog-capture', {
      channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1]
    })
    const chunks = []
    const start = context.currentTime
    const name = $('#title').textContent
    activeCapture = node
    source.connect(node).connect(context.destination)
    recorder.classList.add('recording')
    recorder.textContent = '■ 0:00'
    audioButtons.forEach(button => button.disabled = true)
    $('#duration').textContent = 'Идёт запись. Нажмите ■ для завершения.'
    const timer = setInterval(() => {
      const elapsed = context.currentTime - start
      recorder.textContent = '■ ' + timeLabel(elapsed)
      if (elapsed >= 300) stopCapture()
    }, 200)
    node.port.onmessage = ({ data }) => {
      if (data !== null) {
        chunks.push(data)
        return
      }
      clearInterval(timer)
      source.disconnect(node)
      node.disconnect()
      node.port.close()
      activeCapture = null
      recorder.disabled = false
      recorder.classList.remove('recording')
      recorder.textContent = '● Запись'
      const length = chunks.reduce((total, chunk) => total + chunk.length, 0)
      if (length) {
        take = { name, chunks, rate: context.sampleRate, length }
        $('#duration').textContent = name + ' · ' + (length / context.sampleRate).toFixed(1) + ' с'
      }
      audioButtons.forEach(button => button.disabled = !take)
      if (!downloads.matches(':popover-open') && !$('dialog').open) downloads.showPopover()
    }
  } catch (error) {
    showNotice('Для записи запустите start.cmd или откройте сайт через HTTPS.')
    console.error(error)
  } finally {
    recorder.disabled = false
  }
}
recorder.onclick = () => activeCapture ? stopCapture() : startCapture()

function pcm16(samples) {
  return Int16Array.from(samples, value => Math.round(Math.max(-1, Math.min(1, value)) * 32767))
}

function waveFile({ chunks, rate, length }) {
  const header = new DataView(new ArrayBuffer(44))
  const write = (offset, text) => {
    for (let i = 0; i < text.length; i++) header.setUint8(offset + i, text.charCodeAt(i))
  }
  write(0, 'RIFF')
  header.setUint32(4, 36 + length * 2, true)
  write(8, 'WAVEfmt ')
  header.setUint32(16, 16, true)
  header.setUint16(20, 1, true)
  header.setUint16(22, 1, true)
  header.setUint32(24, rate, true)
  header.setUint32(28, rate * 2, true)
  header.setUint16(32, 2, true)
  header.setUint16(34, 16, true)
  write(36, 'data')
  header.setUint32(40, length * 2, true)
  return new Blob([header, ...chunks.map(pcm16)], { type: 'audio/wav' })
}

$('#wav').onclick = () => download(waveFile(take), take.name + '.wav')

$('#mp3').onclick = async () => {
  const recording = take
  const button = $('#mp3')
  button.disabled = true
  button.textContent = 'Кодирование…'
  try {
    const encoder = new lamejs.Mp3Encoder(1, recording.rate, 192)
    const parts = []
    for (const [index, chunk] of recording.chunks.entries()) {
      if (chunk.length) parts.push(encoder.encodeBuffer(pcm16(chunk)))
      if (index % 12 === 0) await new Promise(resolve => setTimeout(resolve, 0))
    }
    parts.push(encoder.flush())
    download(new Blob(parts, { type: 'audio/mpeg' }), recording.name + '.mp3')
  } catch (error) {
    showNotice('Ошибка кодирования MP3. Запись доступна в WAV.')
    console.error(error)
  } finally {
    button.textContent = 'MP3'
    button.disabled = Boolean(activeCapture)
  }
}

async function readAsset(file) {
  const response = await fetch(file)
  if (!response.ok) throw Error(file)
  return response.text()
}

$('#embed').onclick = async () => {
  const name = $('#title').textContent
  const snapshot = { ...settings }
  const register = octave
  try {
    const [css, tables, audio, app] = await Promise.all(
      ['style.css', 'tables.js', 'audio.js', 'app.js'].map(readAsset)
    )
    const studio = $('#studio').cloneNode(true)
    studio.querySelectorAll('.control, .key, .bar button, .bar select').forEach(node => node.remove())
    studio.querySelector('#table').replaceChildren()
    studio.querySelector('#level').value = 0
    studio.querySelector('#pitch').textContent = ''
    const init = 'octave = ' + register + '; layout();' +
      'for (const [key,value] of Object.entries(' + JSON.stringify(snapshot) + ')) controls[key](value)'
    const html = '<!doctype html><html lang="ru"><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Grogolizer</title><style>' + css + '</style><body>' +
      '<header><strong>Grogolizer</strong><span id="voices"></span></header>' +
      '<main>' + studio.outerHTML + '</main><dialog></dialog><div id="status"></div>' +
      [tables, audio, app, init].map(code => '<script>' + code + '</script>').join('') +
      '</body></html>'
    download(new Blob([html], { type: 'text/html;charset=utf-8' }), name + '.html')
  } catch {
    showNotice('Для экспорта HTML откройте проект через start.cmd.')
  }
}
