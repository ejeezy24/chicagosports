import assert from 'node:assert/strict'
import test from 'node:test'
import { marginCurves } from '../src/margins.js'

const sample = (...diffs) => diffs.map(d => ({ ourScore: String(80 + d), theirScore: '80' }))

test('margin curves use an inclusive threshold, counting ties only at zero or lower', () => {
  const { min, max, curves: [first, second] } = marginCurves([sample(-3, 0, 3, 3), sample(7)])
  assert.equal(min, -3)
  assert.equal(max, 8)
  assert.equal(first.median, 1.5)
  assert.equal(first.count(0), 3)
  assert.equal(first.count(3), 2)
  assert.equal(first.count(4), 0)
  assert.equal(first.heights[3 - min], .5)
  assert.equal(second.count(7), 1)
  assert.equal(second.deviation, 0)
  assert.equal(second.median, 7)
  assert.equal(second.heights.at(-1), 0)
})

test('wide margin ranges bound GPU buffers while retaining exact cursor statistics', () => {
  const { curves: [first] } = marginCurves([sample(-60, 60), sample(-40)])
  assert.equal(first.heights.length, 96)
  assert.equal(first.heights[0], 1)
  assert.equal(first.heights.at(-1), 0)
  assert.equal(first.count(-59), 1)
  assert.equal(first.count(60), 1)
  assert.equal(first.deviation, 60)
})
