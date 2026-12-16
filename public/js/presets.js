const storageKey = 'grogolizer.v1'
const dialog = $('dialog')
const form = $('form')
const [category, sort, period] = document.querySelectorAll('#list select')
let page = 'studio'
let records = []
let currentCategory = 'Пэд'
let requestId = 0
const presetSpecs = specs.filter(([, key]) => key !== 'volume')
const defaultParams = Object.fromEntries(presetSpecs.map(([, key, , , , , initial]) => [key, initial]))
defaultParams.table = 0
let savedParams = { ...defaultParams }
const confirmation = $('#preset-confirmation')
let confirmationTrigger

function hasUnsavedChanges() {
  const keys = Object.keys(defaultParams)
  return keys.some(key => settings[key] !== savedParams[key]) &&
    keys.some(key => settings[key] !== defaultParams[key])
}

function closeConfirmation() {
  if (confirmation.matches(':popover-open')) confirmation.hidePopover()
  confirmationTrigger?.classList.remove('delete-pending')
  confirmationTrigger = undefined
}

confirmation.addEventListener('toggle', event => {
  if (event.newState === 'closed') closeConfirmation()
})
confirmation.querySelector('.cancel-action').onclick = () => {
  const trigger = confirmationTrigger
  closeConfirmation()
  trigger?.focus({ preventScroll: true })
}
window.addEventListener('resize', closeConfirmation)
window.addEventListener('scroll', closeConfirmation, { passive: true })

function confirmPresetAction(trigger, message, actionLabel, action, isDelete = false) {
  closeConfirmation()
  confirmationTrigger = trigger
  trigger.classList.toggle('delete-pending', isDelete)
  $('#confirmation-message').textContent = message
  const commit = confirmation.querySelector('.commit-action')
  commit.textContent = actionLabel
  commit.classList.toggle('danger', isDelete)
  commit.classList.toggle('hot', !isDelete)
  commit.onclick = () => {
    closeConfirmation()
    try {
      action()
    } catch (error) {
      showNotice(error.message)
    }
  }
  confirmation.showPopover()
  const anchor = trigger.getBoundingClientRect()
  const { width, height } = confirmation.getBoundingClientRect()
  const left = Math.max(12, Math.min(anchor.right - width, document.documentElement.clientWidth - width - 12))
  const top = anchor.bottom + height + 12 > innerHeight
    ? Math.max(12, anchor.top - height - 10)
    : anchor.bottom + 10
  confirmation.style.left = `${left}px`
  confirmation.style.top = `${top}px`
  confirmation.querySelector('.cancel-action').focus({ preventScroll: true })
}

function validLocalPreset(item) {
  if (!item || typeof item.id !== 'string' || typeof item.name !== 'string' ||
      !Number.isFinite(item.date) || typeof item.category !== 'string' || !item.params) return false
  const table = item.params.table ?? 0
  return Number.isInteger(table) && Boolean(waveTables.banks[table]) &&
    presetSpecs.every(([, key, , min, max]) => {
      if (['drive', 'vowel', 'bite'].includes(key) && !(key in Object(item.params))) return true
      const value = item.params[key]
      return Number.isFinite(value) && value >= min && value <= max
    })
}

function library() {
  const raw = localStorage.getItem(storageKey)
  if (raw === null) return []
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    data = null
  }
  const valid = Array.isArray(data) ? data.filter(validLocalPreset) : []
  if (!Array.isArray(data) || valid.length !== data.length) {
    localStorage.setItem(storageKey + '.backup.' + Date.now(), raw)
    saveLocal(valid)
    showNotice('Повреждённые данные сохранены отдельно. Доступно пресетов: ' + valid.length)
  }
  return valid
}
function saveLocal(data) {
  localStorage.setItem(storageKey, JSON.stringify(data))
}
async function request(path = '', method = 'GET', body) {
  if (location.protocol === 'file:') throw Error('Для каталога запустите node server.js и откройте localhost:3030')
  const response = await fetch('/api/presets' + path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (response.status === 404 && path === '' && method === 'GET') {
    throw Error('Каталог недоступен. Запустите start.cmd или node server.js и откройте localhost:3030.')
  }
  if (!response.ok) throw Error(`Запрос отклонён · ${response.status}`)
  return response.json()
}
function loadPreset(item) {
  silence()
  for (const [key, initial] of Object.entries(defaultParams)) {
    controls[key](item.params[key] ?? initial)
  }
  octave = Number.isInteger(item.params.octave) ? Math.max(0, Math.min(6, item.params.octave)) : 3
  layout()
  $('#pitch').textContent = noteName(0) + ' · ' + synth.frequency((octave+1)*12).toFixed(2) + ' Hz'
  savedParams = { ...settings }
  $('#title').textContent = item.name
  currentCategory = item.category
  navigate('studio')
}
$('#reset').onclick = () => loadPreset({ name: 'Мягкий свет', category: 'Пэд', params: {} })
const factory = $('#factory')
factoryPresets.forEach((preset, index) => factory.add(new Option(preset.name, index)))
factory.onchange = () => {
  const item = factoryPresets[factory.value]
  factory.selectedIndex = 0
  factory.blur()
  if (!item) return
  if (hasUnsavedChanges()) {
    confirmPresetAction(factory, 'Несохранённые изменения будут потеряны. Открыть «' + item.name + '»?', 'Открыть', () => loadPreset(item))
  } else {
    loadPreset(item)
  }
}

function edit(publish) {
  silence()
  form.querySelector('h2').textContent = publish ? 'Опубликовать в каталоге' : 'Сохранить в библиотеку'
  form.querySelector('input').value = $('#title').textContent
  form.querySelector('select').value = currentCategory
  form.querySelector('p').textContent = ''
  dialog.showModal()
  form.onsubmit = async e => {
    e.preventDefault()
    const { volume, ...params } = settings
    params.octave = octave
    const name = form.querySelector('input').value.trim()
    const item = { name, category: form.querySelector('select').value, params }
    const submit = form.querySelector('.hot')
    submit.disabled = true
    try {
      if (publish) await request('', 'POST', item)
      else saveLocal([{ ...item, id: crypto.randomUUID(), date: Date.now() }, ...library()])
      $('#title').textContent = name
      currentCategory = item.category
      savedParams = { ...params }
      dialog.close()
      showNotice(publish ? 'Опубликовано' : 'Сохранено')
    } catch (error) { form.querySelector('p').textContent = error.message }
    finally { submit.disabled = false }
  }
}
form.querySelector('button').onclick = () => dialog.close()
$('#publish').onclick = () => edit(true)
$('#save').onclick = () => edit(false)
function button(text, action) {
  const node = document.createElement('button')
  node.textContent = text
  node.onclick = async () => {
    node.disabled = true
    try { await action() } catch (error) { showNotice(error.message) }
    finally { node.disabled = false }
  }
  return node
}
function starButton(preset) {
  const star = document.createElement('button')
  star.className = 'preset-star'
  const icon = document.createElement('span')
  icon.setAttribute('aria-hidden', 'true')
  const count = document.createTextNode('')
  star.append(icon, count)

  function paint() {
    star.setAttribute('aria-pressed', Boolean(preset.liked))
    const action = preset.liked ? 'Снять звезду' : 'Поставить звезду'
    star.setAttribute('aria-label', action + '. Всего звёзд: ' + preset.stars)
    icon.textContent = preset.liked ? '★' : '☆'
    count.data = String(preset.stars)
  }

  star.onclick = async () => {
    if (star.hasAttribute('aria-busy')) return
    star.setAttribute('aria-busy', 'true')
    try {
      const result = await request('/' + preset.id + '/star', preset.liked ? 'DELETE' : 'PUT')
      Object.assign(preset, result)
      paint()
      star.querySelector('.star-spark')?.remove()
      if (preset.liked && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const burst = document.createElement('span')
        burst.className = 'star-spark'
        burst.setAttribute('aria-hidden', 'true')
        burst.textContent = '★'
        for (let i = 0; i < 10; i++) {
          const ray = document.createElement('span')
          ray.style.setProperty('--direction', (i * 36 + 12) + 'deg')
          ray.style.setProperty('--distance', i % 2 ? '32px' : '44px')
          burst.append(ray)
        }
        burst.onanimationend = event => {
          if (event.target === burst) burst.remove()
        }
        star.append(burst)
      }
    } catch (error) {
      showNotice(error.message)
    } finally {
      star.removeAttribute('aria-busy')
    }
  }
  paint()
  return star
}

function render(animateRows = false) {
  closeConfirmation()
  const rows = $('#rows')
  rows.replaceChildren()
  const query = $('#list input').value.trim().toLowerCase()
  const filtered = records.filter(r => r.name.toLowerCase().includes(query) &&
    (!category.selectedIndex || category.value === r.category) &&
    (!Number(period.value) || Date.now() - r.date <= Number(period.value) * 86400000))
  filtered.sort((a, b) => [b.rankStars - a.rankStars, b.uses - a.uses, b.date - a.date, a.date - b.date][sort.selectedIndex] || b.date - a.date)
  if (!filtered.length) rows.textContent = 'Пресетов не найдено'
  for (const r of filtered) {
    const row = document.createElement('div')
    row.className = 'row'
    const name = document.createElement('b')
    name.textContent = r.name
    row.append(name, r.category, ' · ' + new Date(r.date).toLocaleDateString('ru'))
    if (page === 'public') {
      const star = starButton(r)
      const count = document.createElement('span')
      count.textContent = 'Открытий · ' + r.uses
      row.append(count, star, button('В библиотеку', () => {
        const items = library()
        if (!items.some(x => x.id === r.id)) saveLocal([r, ...items])
        navigate('library')
      }))
    } else {
      const remove = button('Удалить', () => confirmPresetAction(remove, `Удалить «${r.name}» из личной библиотеки?`, 'Удалить', () => {
        saveLocal(library().filter(x => x.id !== r.id))
        records = library()
        render()
        showNotice('Пресет удалён')
      }, true))
      row.append(remove)
    }
    function openPreset() {
      if (page === 'public') request('/' + r.id + '/use', 'PUT').catch(() => showNotice('Открытие не учтено'))
      loadPreset(r)
    }
    const open = button('Открыть', () => {
      if (hasUnsavedChanges()) {
        confirmPresetAction(open, `Есть несохранённые настройки. При открытии «${r.name}» они будут потеряны.`, 'Открыть пресет', openPreset)
      } else {
        openPreset()
      }
    })
    row.append(open)
    if (animateRows) {
      row.classList.add('row-enter')
      row.style.setProperty('--row-delay', `${Math.min(rows.childElementCount, 5) * 28}ms`)
    }
    rows.append(row)
  }
}
async function navigate(tab) {
  closeConfirmation()
  const id = ++requestId
  silence()
  const isTabChange = page !== tab
  page = tab
  document.querySelectorAll('nav button').forEach(n => n.setAttribute('aria-pressed', n.dataset.tab === page))
  $('#studio').hidden = page !== 'studio'
  $('#list').hidden = page === 'studio'
  if (isTabChange) {
    const section = page === 'studio' ? $('#studio') : $('#list')
    section.getAnimations().forEach(animation => animation.cancel())
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = reducedMotion ? { opacity: 0.6 } : { opacity: 0, transform: 'translateY(7px)' }
    section.animate([start, { opacity: 1, transform: 'translateY(0)' }], {
      duration: reducedMotion ? 100 : 240,
      easing: 'cubic-bezier(0.2, 0, 0, 1)'
    })
  }
  if (page === 'studio') return
  const shared = tab === 'public'
  $('#heading').textContent = shared ? 'Каталог' : 'Мои пресеты'
  $('#list input').value = ''
  category.selectedIndex = period.selectedIndex = 0
  sort.selectedIndex = shared ? 0 : 2
  sort.options[0].disabled = sort.options[1].disabled = !shared
  records = []
  const rows = $('#rows')
  const loading = document.createElement('div')
  loading.className = 'loading-row'
  loading.setAttribute('role', 'status')
  loading.textContent = 'Загрузка пресетов…'
  rows.replaceChildren(loading)
  rows.setAttribute('aria-busy', 'true')
  try {
    const data = shared ? await request() : library()
    if (id !== requestId) return
    records = shared ? data.map(item => ({ ...item, rankStars: item.stars })) : data
    render(true)
  } catch (error) {
    if (id === requestId) rows.replaceChildren(error.message + ' ', button('Повторить', () => navigate(tab)))
  } finally {
    if (id === requestId) rows.removeAttribute('aria-busy')
  }
}
document.querySelectorAll('nav button').forEach(n => n.onclick = () => navigate(n.dataset.tab))
$('#list .bar').oninput = () => {
  if (!$('#rows').hasAttribute('aria-busy') && !$('#rows > button')) render()
}
navigate('studio')


