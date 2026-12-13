import assert from 'node:assert/strict'
import test from 'node:test'
import { EventEmitter } from 'node:events'
import { streamVitals, activityPercent, createSystemStatus, systemStatusIntent } from '../bridge/system-status.mjs'

test('recognizes exact local status requests without matching ordinary discussion', () => {
  assert.equal(systemStatusIntent('Jarvis, PC ka status?'), true)
  assert.equal(systemStatusIntent('cpu aur ram'), true)
  assert.equal(systemStatusIntent('what is CPU?'), false)
  assert.equal(systemStatusIntent('system status and restart'), false)
})

test('CPU activity aggregates times and refuses inconsistent counter readings', () => {
  const before = [{total:300,idle:100},{total:300,idle:100}]
  const after = [{total:400,idle:120},{total:500,idle:140}]
  assert.equal(activityPercent(before,after),80)
  assert.equal(activityPercent(before,before),null)
  assert.equal(activityPercent(after,before),null)
  assert.equal(activityPercent(before,after.slice(1)),null)
  assert.equal(activityPercent(before,[{total:350,idle:180},after[1]]),null)
})

test('formats read-only resources and degrades cleanly when drive stats are unavailable', async () => {
  const make = (readDisk) => {
    let tick = 0
    return createSystemStatus({
      readCpu:() => ++tick === 1 ? [{total:100,idle:20}] : [{total:200,idle:70}],
      readTotal: () => 16 * 1024 ** 3,
      readFree: () => 4 * 1024 ** 3,
      readUptime: () => 90060,
      readDisk, pause: async () => {},
    })
  }
  const signal = new AbortController().signal
  const result = await make(async () => ({blocks: 64, bavail: 32, bsize: 1024 ** 3}))(signal)
  assert.match(result.panel.html,/50%.*4\.0 GiB \/ 16\.0 GiB.*1d 1h 1m.*32\.0 GiB \/ 64\.0 GiB/)
  assert.match((await make(async () => {throw Error('statfs')})(signal)).panel.html,/drive available \/ total · unavailable/)
  await assert.rejects(make(async () => ({}))(AbortSignal.abort()),{name:'AbortError'})
})

test('HUD telemetry is bounded, pauses on backpressure and stops on disconnect', t => {
  t.mock.timers.enable({apis:['setInterval']})
  const frames = []
  const socket = Object.assign(new EventEmitter(), {
    readyState:1, bufferedAmount:0, send: value => frames.push(JSON.parse(value)),
  })
  streamVitals(socket)
  assert.deepEqual(Object.keys(frames[0]).sort(), ['cores','cpu','ram','storage','type','up'])
  assert.equal(frames[0].cpu, null)
  socket.bufferedAmount = 20000
  t.mock.timers.tick(1000)
  assert.equal(frames.length,1)
  socket.bufferedAmount = 0
  t.mock.timers.tick(1000)
  assert.equal(frames.length,2)
  socket.emit('close')
  t.mock.timers.tick(3000)
  assert.equal(frames.length,2)
})
