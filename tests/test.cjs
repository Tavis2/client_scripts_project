const assert = require('node:assert/strict')
const { chromium } = require('playwright')
process.env.GROG_DB = ':memory:'
process.env.GROG_PORT = '3087'
require('../server/server.js')

async function test() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--no-proxy-server'] })
  try {
    const url = 'http://localhost:3087'
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(url)
    assert.equal(await page.locator('#table option').count(), 12)
    assert.equal(await page.inputValue('#factory'), '')
    await page.selectOption('#factory', {label:'Jawbreaker'})
    await page.selectOption('#table', '2')
    await page.selectOption('#factory', { label: 'Jawbreaker' })
    assert.equal(await page.inputValue('#table'), '11')
    assert.equal(await page.locator('#preset-confirmation:popover-open').count(), 0)
    await page.click('#preview')
    await page.waitForFunction(() => document.querySelector('#demo-info progress').value > 0.2 &&
      document.querySelector('#level').value > 0)
    assert.ok(await page.isVisible('#demo-info'))
    await page.click('#preview')
    assert.ok(await page.isHidden('#demo-info'))
    assert.equal(await page.inputValue('#table'), '11')
    await page.click('#publish')
    await page.fill('form input', 'Проверка')
    await page.click('form .hot')
    await page.waitForSelector('dialog', { state: 'hidden' })
    const phone = await browser.newPage({ hasTouch: true, isMobile: true, viewport: {width: 390, height: 844} })
    phone.on('pageerror', error => errors.push(error.message))
    await phone.goto(url)
    await phone.click('[data-tab=public]')
    await phone.locator('.row').filter({ hasText: 'Проверка' }).locator('button:last-child').click()
    assert.equal(await phone.inputValue('#table'), '11')
    assert.equal(await phone.inputValue('#grit input[type=range] >> nth=0'), '78')
    await phone.waitForTimeout(300)
    await phone.locator('#keys').scrollIntoViewIfNeeded()
    const cdp = await phone.context().newCDPSession(phone)
    const points = []
    for (const index of [0, 2, 4, 5]) {
      const box = await phone.locator('.key').nth(index).boundingBox()
      points.push({ x: box.x + box.width/2, y: box.y + box.height - 18, id: index })
    }
    await cdp.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:points})
    assert.equal(await phone.locator('.key.down').count(), 4)
    await cdp.send('Input.dispatchTouchEvent', {type:'touchCancel',touchPoints:[]})
    assert.equal(await phone.locator('.key.down').count(), 0)
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth),390)
    console.log('Two profiles, four touches and cancellation passed')
    await page.bringToFront()
    await page.click('#save')
    await page.click('form .hot')
    await page.evaluate(() => {
      const data = JSON.parse(localStorage['grogolizer.v1'])
      delete data[0].params.table
      localStorage['grogolizer.v1'] = JSON.stringify([...data, null, {params:{}}])
    })
    await page.click('[data-tab=library]')
    assert.equal(await page.locator('.row').count(),1)
    await page.click('.row button:last-child')
    assert.equal(await page.inputValue('#table'),'0')
    await page.evaluate(() => localStorage['grogolizer.v1']='broken')
    await page.click('[data-tab=library]')
    assert.equal(await page.evaluate(() => localStorage['grogolizer.v1']), '[]')
    assert.equal(await page.evaluate(() => Object.keys(localStorage).filter(k=>k.includes('.backup.')).length),2)
    console.log('Partial recovery, legacy presets and invalid JSON passed')

    // Render a single held test tone at a fixed sample rate, then check its release.
    const probe = await browser.newPage()
    await probe.addInitScript(() => {
      window.AudioContext = class extends OfflineAudioContext {
        constructor() {
          super(1, 48000*3, 48000)
          window.testContext = this
        }
      }
    })
    await probe.goto(url)
    const result = await probe.evaluate(async () => {
      controls.mix(0)
      controls.release(80)
      controls.table(11)
      controls.drive(78)
      controls.vowel(94)
      controls.sustain(85)
      controls.depth(60)
      synth.play('probe', 36)
      const context = window.testContext
      const events = []
      for (let i=1; i<=22; i++) {
        events.push(context.suspend(i*0.08).then(async () => {
          controls.table(i%12)
          controls.drive(i%2 ? 80 : 0)
          controls.vowel(i%2 ? 92 : 20)
          controls.position(i%2 ? 0 : 100)
          controls.cut(i%2 ? 1200 : 4800)
          controls.q(i%2 ? 1 : 6)
          await context.resume()
        }))
      }
      events.push(context.suspend(2).then(async () => {
        synth.stop('probe')
        await context.resume()
      }))
      const audio = await context.startRendering()
      await Promise.all(events)
      const samples = audio.getChannelData(0)
      let peak=0, tail=0, jump=0, quiet=0, longest=0
      for (let i=1; i<samples.length; i++) {
        const value = Math.abs(samples[i])
        peak=Math.max(peak,value)
        jump=Math.max(jump,Math.abs(samples[i]-samples[i-1]))
        if (i>48000*2.4) tail=Math.max(tail,value)
        if (i>4800 && i<96000) {
          quiet=value<0.00001 ? quiet+1 : 0
          longest=Math.max(longest,quiet)
        }
      }
      return {peak,tail,jump,longest}
    })
    console.log(result)
    assert.ok(result.peak>0.001 && result.peak<1)
    assert.ok(result.tail<0.00001 && result.longest<480 && result.jump<0.08)
    await page.click('[data-tab=studio]')
    await page.selectOption('#table','1')
    await page.keyboard.down('z')
    await page.waitForFunction(()=>document.querySelector('#level').value>0)
    for (let i=0;i<30;i++) await page.selectOption('#table',String(i%12))
    await page.keyboard.up('z')
    await page.waitForFunction(()=>document.querySelector('#level').value<0.0001)
    await page.click('#reset')
    await page.selectOption('#factory',{label:'Jawbreaker'})
    for (let i=0; i<36; i++) {
      await page.keyboard.press('z')
    }
    await page.waitForTimeout(2600)
    assert.equal(await page.locator('.key.down').count(),0)
    assert.ok(await page.locator('#level').evaluate(m => m.value < 0.0001))
    await page.waitForFunction(()=>!document.querySelector('#status').textContent)
    await page.click('#note')
    if (process.env.GROG_SCREEN) await page.screenshot({path:process.env.GROG_SCREEN,fullPage:true})
    assert.deepEqual(errors,[])
    console.log('All passed')
  } finally { await browser.close() }
}
test().then(()=>process.exit(0), error=>{console.error(error);process.exit(1)})





