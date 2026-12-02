// Self-check for Brain.js: node tools/test_brain.js
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert")

const src = fs.readFileSync(path.join(__dirname, "..", "Brain.js"), "utf8").replace(".pragma library", "")
const B = {}
vm.runInNewContext(src, B)

let seed = 42
const rand = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296
const bounds = { w: 1824, floor: 984 }
const s = B.create(100, bounds.floor)
const seen = new Set()

for (let i = 0; i < 30 * 60 * 30; i++) { // 30 simulated minutes
  B.tick(s, 1 / 30, bounds, rand)
  seen.add(s.mode)
  assert(s.x >= 0 && s.x <= bounds.w, "x out of bounds: " + s.x)
  assert.strictEqual(s.y, bounds.floor)
  assert(B.ANIMS[s.mode], "no animation for mode " + s.mode)
}
for (const m of ["idle", "walk", "sit", "sleep", "groom", "yawn", "stretch"]) assert(seen.has(m), "never entered " + m)

B.pet(s)
assert.strictEqual(s.mode, "petted")
B.grab(s); s.x = -500; s.y = 100
B.tick(s, 1 / 30, bounds, rand)
assert.strictEqual(s.y, 100, "held pet must not move on its own")
B.pet(s)
assert.strictEqual(s.mode, "held", "cannot pet while held")
B.drop(s)
for (let i = 0; i < 90 && s.mode === "fall"; i++) B.tick(s, 1 / 30, bounds, rand)
assert.strictEqual(s.mode, "idle")
assert.strictEqual(s.y, bounds.floor)
assert.strictEqual(s.x, 0, "dropped off-screen pet is clamped back")

// Climbing up behind a window and peeking over its top edge
const win = { id: "0xabc", x: 200, y: 38, w: 900 }
const wb = { w: 1824, floor: 984, size: 96, peek: 30, ledges: [win] }
const until = (mode, max = 30 * 60 * 30) => {
  for (let i = 0; i < max && s.mode !== mode; i++) {
    const was = s.mode
    B.tick(s, 1 / 30, wb, rand)
    assert(B.ANIMS[s.mode], "no animation for mode " + s.mode)
    assert(!(B.ON_LEDGE[was] && s.mode === "fall" && wb.ledges.length), "fell off a window that is still there")
    if (s.mode === "climb" || s.mode === "descend") assert(s.y <= wb.floor && s.y >= win.y - wb.size - 1, "stays between the floor and just over the edge")
    if (B.PEEKING[s.mode]) assert(s.clipBottom === win.y && s.clipTop === -Infinity, "only the part above the edge shows")
    else if (B.ON_LEDGE[s.mode]) assert(s.clipTop === win.y && s.clipBottom === Infinity, "only the part below the edge shows")
    else assert(s.clipTop === -Infinity && s.clipBottom === Infinity, "fully visible off the window")
  }
  assert.strictEqual(s.mode, mode, "never reached " + mode)
}
until("climb")
assert(s.x >= win.x && s.x + wb.size <= win.x + win.w, "climbs within the window")
let climbTicks = 0
while (s.mode === "climb") { B.tick(s, 1 / 30, wb, rand); climbTicks++ }
assert(climbTicks / 30 > 8, "the climb should take a while, took " + (climbTicks / 30).toFixed(1) + "s")
until("peek")
assert.strictEqual(s.y, win.y - wb.peek, "peeks with her ears and eyes above the edge")
until("descend")
assert(s.y + wb.size <= win.y + 5, "comes back over the edge from behind it")
until("idle", 30 * 20)
assert.strictEqual(s.y, wb.floor, "back on the floor")

until("peek")
B.pet(s)
assert.strictEqual(s.mode, "peekdown", "petting her while she peeks makes her duck")

until("peek")
wb.ledges = [] // window closes
for (let i = 0; i < 90 && s.mode !== "idle"; i++) B.tick(s, 1 / 30, wb, rand)
assert.strictEqual(s.mode, "idle", "falls when the window goes away")
assert.strictEqual(s.y, wb.floor)
assert(s.clipTop === -Infinity && s.clipBottom === Infinity)

// Chasing the mouse
const cb = { w: 1824, floor: 984, size: 96, peek: 30, ledges: [], ballSize: 36, cursor: null }
const c = B.create(500, cb.floor)
let crouched = false, pounced = false, bored = false
for (let i = 0; i < 30 * 60; i++) {
  cb.cursor = { x: 800 + 30 * Math.sin(i / 3), y: cb.floor + 60 }   // wiggling near the floor
  B.tick(c, 1 / 30, cb, rand)
  crouched = crouched || c.mode === "crouch"
  if (c.mode === "pounce") {
    pounced = true
    assert(c.y <= cb.floor && c.y >= cb.floor - 60, "pounce arc out of range: " + c.y)
  }
  bored = bored || c.bored > 0
  assert(c.x >= 0 && c.x <= cb.w)
}
assert(crouched && pounced, "never stalked and pounced the mouse")
assert(bored, "never got bored of the mouse")

const far = B.create(500, cb.floor)
for (let i = 0; i < 30 * 60 * 5; i++) {
  cb.cursor = { x: 800 + 30 * Math.sin(i / 3), y: 100 }   // moving, but high up the screen
  B.tick(far, 1 / 30, cb, rand)
  assert(far.mode !== "crouch" && far.mode !== "pounce", "chased a mouse that was nowhere near the floor")
}

// Yarn ball
cb.cursor = null
const k = B.create(300, cb.floor)
B.spawnBall(k, cb)
let bats = 0
for (let i = 0; i < 30 * 45; i++) {
  const was = k.mode
  B.tick(k, 1 / 30, cb, rand)
  if (k.mode === "bat" && was !== "bat") bats++
  if (k.ball) {
    assert(k.ball.x >= 0 && k.ball.x <= cb.w + cb.size - cb.ballSize, "ball left the screen")
    assert(k.ball.y >= 0 && k.ball.y <= cb.floor + cb.size - cb.ballSize, "ball fell through the floor")
    assert(B.yarnFrame(k.ball, cb.ballSize) >= 0 && B.yarnFrame(k.ball, cb.ballSize) < B.YARN_FRAMES)
  }
}
assert(bats >= 3, "batted the ball only " + bats + " times")
assert.strictEqual(k.ball, null, "ball should go away after a while")
assert.notStrictEqual(k.mode, "run", "stops chasing once the ball is gone")

// Adaptive tick rate: slow while still, full rate while moving, and the pet still lives a normal life
assert.strictEqual(B.tickInterval("run", false), 33)
assert.strictEqual(B.tickInterval("climb", false), 33)
assert.strictEqual(B.tickInterval("sleep", true), 33, "a ball in play always gets the full rate")
assert(B.tickInterval("sleep", false) > B.tickInterval("sit", false) && B.tickInterval("sit", false) > 33)
const ab = { ...cb, ledges: [win], ballSize: 36 }
const a = B.create(500, ab.floor)
const seenA = new Set()
let simulated = 0, ticks = 0
while (simulated < 30 * 60) {
  const dt = B.tickInterval(a.mode, !!a.ball) / 1000
  B.tick(a, dt, ab, rand)
  simulated += dt; ticks++
  seenA.add(a.mode)
  assert(a.x >= 0 && a.x <= ab.w)
  if (!B.ON_LEDGE[a.mode] && a.mode !== "fall") assert.strictEqual(a.y, ab.floor)
}
for (const m of ["idle", "walk", "sit", "sleep", "climb", "peek", "descend"]) assert(seenA.has(m), "adaptive: never entered " + m)
assert(ticks / simulated < 18, "should tick well under 30/s on average, did " + (ticks / simulated).toFixed(1) + "/s")

// Care reminders: she sits and asks, ignores the mouse meanwhile, and a click serves it
const tick30 = (c, bb, n) => { for (let i = 0; i < n; i++) { B.tick(c, 1 / 30, bb, rand); assert(B.ANIMS[c.mode], "no animation for " + c.mode) } }
const rb = { ...cb, ledges: [], ballSize: 36, cursor: { x: 1500, y: cb.floor + 40 } }
const r = B.create(300, rb.floor)
B.want(r, "water")
assert.strictEqual(r.mode, "ask")
for (let i = 0; i < 30 * 200; i++) {   // a wiggling mouse right next to her doesn't distract her
  rb.cursor = { x: r.x + 60 + (i % 2) * 20, y: rb.floor + 40 }
  B.tick(r, 1 / 30, rb, rand)
  assert.strictEqual(r.mode, "ask", "keeps asking, was " + r.mode)
}
B.pet(r, rb)
assert.strictEqual(r.mode, "drink")
assert.strictEqual(r.want, null)
tick30(r, rb, 30 * 4.1)
assert.strictEqual(r.mode, "petted", "happy after a drink")
B.want(r, "food"); B.pet(r, rb)
assert.strictEqual(r.mode, "eat")
B.want(r, "break"); B.pet(r, rb)
assert(r.ball && r.want === null, "a break brings out the ball")
tick30(r, rb, 30 * 3)
assert.strictEqual(r.mode, "run", "and she plays with it")
B.want(r, null)

// Ignored for NAG_AFTER: she walks over to the mouse, bubble bouncing, and asks there
const n = B.create(100, rb.floor)
rb.cursor = { x: 1200, y: rb.floor + 40 }
B.want(n, "food")
tick30(n, rb, 30 * (B.NAG_AFTER + 1))
assert(n.nag && n.mode === "walk", "goes to nag, was " + n.mode)
for (let i = 0; i < 30 * 30; i++) {   // the mouse wiggles; she's on a mission, not hunting
  rb.cursor = { x: 1200 + (i % 2) * 10, y: rb.floor + 40 }
  B.tick(n, 1 / 30, rb, rand)
  assert(n.mode === "walk" || n.mode === "ask", "got distracted into " + n.mode)
}
assert.strictEqual(n.mode, "ask")
assert(Math.abs(n.x + rb.size / 2 - 1200) < 5, "asks right by the mouse")
B.want(n, null)
assert(n.mode !== "ask" && !n.nag, "cancelled reminder stops the asking")

// Asked while up on a window: finishes the trip, then asks on the floor
const w2 = B.create(500, ab.floor)
for (let i = 0; i < 30 * 60 * 30 && w2.mode !== "climb"; i++) B.tick(w2, 1 / 30, ab, rand)
assert.strictEqual(w2.mode, "climb")
B.want(w2, "water")
assert.strictEqual(w2.mode, "climb", "doesn't let go of the window")
for (let i = 0; i < 30 * 120 && w2.mode !== "ask"; i++) B.tick(w2, 1 / 30, ab, rand)
assert.strictEqual(w2.mode, "ask")
assert.strictEqual(w2.y, ab.floor)

// Energy: a lazy cat sleeps more than a playful one
function sleepShare(energy) {
  const eb = { w: 1824, floor: 984, size: 96, peek: 30, ledges: [], ballSize: 36, cursor: null, energy }
  const e = B.create(500, eb.floor)
  let asleep = 0
  const ticks = 30 * 60 * 60
  for (let i = 0; i < ticks; i++) {
    B.tick(e, 1 / 30, eb, rand)
    if (e.mode === "sleep") asleep++
  }
  return asleep / ticks
}
const lazy = sleepShare(0), playful = sleepShare(1)
assert(lazy > playful * 2, `lazy cat should sleep much more: lazy ${lazy.toFixed(2)} playful ${playful.toFixed(2)}`)

// Time of day
assert(B.timeEnergy(3) < 0.1 && B.timeEnergy(10) > 0.8 && B.timeEnergy(20) < 0.35, "day curve shape")
assert(B.timeEnergy(6) < B.timeEnergy(9), "sleeps in, then wakes up")
assert(Math.abs(B.timeEnergy(24) - B.timeEnergy(0)) < 1e-9 && Math.abs(B.timeEnergy(-1) - B.timeEnergy(23)) < 1e-9)
for (let h = 0; h < 24; h += 0.25) {
  for (const base of [0, 0.5, 1]) {
    const e = B.effectiveEnergy(base, h)
    assert(e >= 0 && e <= 1, "energy out of range at " + h)
  }
  assert(B.dayPhase(h).length > 0)
}
assert(B.effectiveEnergy(1, 2) > B.effectiveEnergy(0, 2), "a playful cat is livelier at night than a lazy one")
const night = sleepShare(B.effectiveEnergy(0.5, 2)), morning = sleepShare(B.effectiveEnergy(0.5, 10))
assert(night > 0.5, "should sleep most of the night, slept " + night.toFixed(2))
assert(night > morning * 3, `sleeps far more at night: night ${night.toFixed(2)} morning ${morning.toFixed(2)}`)

// Nap spot and length: she walks to the edge first, then sleeps the set time (±15%)
const nb = { w: 1824, floor: 984, size: 96, energy: 0, napSpot: "right", napSeconds: 300 }
const nap = B.create(500, nb.floor)
let naps = 0
for (let i = 0; i < 30 * 60 * 60 && naps < 5; i++) {
  const was = nap.mode
  B.tick(nap, 1 / 30, nb, rand)
  if (nap.mode === "sleep" && was !== "sleep") {
    naps++
    assert.strictEqual(nap.x, nb.w, "naps at the right edge")
    assert(nap.until >= 255 && nap.until <= 345, "nap length " + nap.until)
  }
  if (nap.mode === "walk" && nap.napping > 0 && naps === 2) { B.pet(nap); assert.strictEqual(nap.napping, 0, "petting cancels the trip") }
}
assert(naps >= 3, "took naps: " + naps)

// ---------- Dog: stays on the ground, fetches, has his own idle habits ----------
{
  const d = B.create(400, bounds.floor)
  const db = { w: 1824, floor: 984, size: 96, peek: 30, ballSize: 36, ledges: [win], species: "dog", energy: 0.8 }
  const modes = new Set()
  for (let i = 0; i < 30 * 60 * 60; i++) {
    B.tick(d, 1 / 30, db, rand)
    modes.add(d.mode)
    assert(B.ANIMS[d.mode], "no animation for mode " + d.mode)
    assert(!B.ON_LEDGE[d.mode], "a dog never climbs")
    assert.strictEqual(d.y, db.floor)
  }
  for (const m of ["sniff", "bark", "spin", "walk", "sleep"]) assert(modes.has(m), "dog never entered " + m)
  assert(!modes.has("bat"), "a dog fetches instead of batting")

  // Fetch: thrown from where he stands, carried back there, dropped, then left alone.
  d.x = 300; B.grab(d); B.drop(d)
  for (let i = 0; i < 90 && d.mode === "fall"; i++) B.tick(d, 1 / 30, db, rand)
  B.spawnBall(d, db)
  const home = d.ball.home
  assert.strictEqual(home, 300 + db.size / 2)
  let far = 0, carried = false
  for (let i = 0; i < 30 * 30 && !(d.ball && d.ball.fetched); i++) {
    B.tick(d, 1 / 30, db, rand)
    assert(d.ball, "the ball must outlive the fetch")
    far = Math.max(far, Math.abs(d.ball.x - home))
    if (d.mode === "carry") {
      carried = true
      assert(d.ball.carried && Math.abs(d.ball.x - d.x) < db.size, "the ball rides in his mouth")
    }
  }
  assert(far > 300, "the ball should fly well away, got " + far)
  assert(carried && d.ball.fetched, "he brings it back")
  assert(d.mode === "invite" || d.mode === "bark", "and bows or barks for another throw, not " + d.mode)
  assert(Math.abs(d.x + db.size / 2 - home) < 2, "back where it was thrown from")
  for (let i = 0; i < 30 * 10; i++) {
    B.tick(d, 1 / 30, db, rand)
    assert(d.mode !== "run" && d.mode !== "carry", "a fetched ball is left alone")
  }
  // Picking the ball up makes it fair game again, and taking it from his mouth stops the carry.
  d.ball.held = true; d.ball.x = 1200; d.ball.y = db.floor
  B.tick(d, 1 / 30, db, rand)
  d.ball.held = false
  for (let i = 0; i < 30 * 30 && d.mode !== "carry"; i++) B.tick(d, 1 / 30, db, rand)
  assert.strictEqual(d.mode, "carry", "fetches a ball that was thrown by hand")
  d.ball.held = true
  B.tick(d, 1 / 30, db, rand)
  assert(d.mode !== "carry" && !d.ball.carried, "lets go when the ball is taken")
}
// ---------- Dog follows the energy setting like the cat does ----------
{
  const share = (species, energy) => {
    const p = B.create(400, bounds.floor), t = {}
    const pb = { w: 1824, floor: 984, size: 96, ballSize: 36, ledges: [], species, energy }
    const n = 30 * 60 * 120
    let here = 0
    for (let i = 0; i < n; i++) {
      B.tick(p, 1 / 30, pb, rand)
      here++
      t[p.mode] = (t[p.mode] || 0) + 1
    }
    for (const m in t) t[m] /= here   // shares of the time on screen
    return t
  }
  const lazy = share("dog", 0.1), lively = share("dog", 0.9)
  assert(lazy.sleep > 0.6 && lazy.sleep > 3 * lively.sleep, "a lazy dog mostly sleeps: " + lazy.sleep + " vs " + lively.sleep)
  const cat = share("cat", 0.1)
  assert(Math.abs(lazy.sleep - cat.sleep) < 0.15, "as much as a lazy cat: " + lazy.sleep + " vs " + cat.sleep)
  const antics = t => (t.bark || 0) + (t.spin || 0)
  assert(antics(lively) > 3 * antics(lazy), "barking and tail-chasing follow the slider")
}

// ---------- Cat and dog out together (each with its own size) ----------
{
  const sizes = { cat: 96, dog: 128 }, floors = { cat: 1080 - 96, dog: 1080 - 128 }
  const mk = () => {
    const cat = B.create(600, floors.cat), dog = B.create(1200, floors.dog)
    const pb = (species, energy) => ({
      w: 1920 - sizes[species], floor: floors[species], size: sizes[species], ballSize: sizes[species] * 0.375,
      ledges: [], species, friend: species === "cat" ? dog : cat, friendSize: sizes[species === "cat" ? "dog" : "cat"], energy
    })
    const step = (n, energy = 0.9) => { for (let i = 0; i < n; i++) { B.tick(cat, 1 / 30, pb("cat", energy), rand); B.tick(dog, 1 / 30, pb("dog", energy), rand) } }
    return { cat, dog, pb, step }
  }
  const run = (energy, minutes) => {
    const w = mk(), seen = { cat: new Set(), dog: new Set() }
    let together = 0, naps = 0
    for (let i = 0; i < 30 * 60 * minutes; i++) {
      w.step(1, energy)
      for (const [k, p] of [["cat", w.cat], ["dog", w.dog]]) {
        seen[k].add(p.mode)
        assert(B.ANIMS[p.mode], "no animation for mode " + p.mode)
        assert.strictEqual(p.y, floors[k], k + " left the floor")
      }
      if (w.dog.mode === "invite" || (w.cat.mode === "bat" && !w.cat.ball)) together++
      if (w.cat.mode === "sleep" && w.dog.mode === "sleep" && Math.abs(w.cat.x - w.dog.x) < 128) naps++
    }
    return { seen, together: together / 30, naps }
  }
  const lively = run(0.9, 120)
  assert(lively.seen.dog.has("invite"), "the dog asks the cat to play")
  assert(lively.seen.cat.has("bat"), "the cat taps the dog")
  assert(!lively.seen.cat.has("invite") && !lively.seen.dog.has("bat"), "each keeps to its own moves")
  assert(lively.together < 120 * 60 * 0.05, "playing stays occasional: " + lively.together + "s in two hours")
  const lazy = run(0.1, 120)
  assert(lazy.together < lively.together, "a lazy pair plays less")
  assert(lazy.naps > 0, "a lazy pair naps side by side now and then")

  // Cuddle: the visitor lies down face to face with the sleeper, heads just overlapping.
  for (const [sleeper, visitor, dir] of [["cat", "dog", 1], ["cat", "dog", -1], ["dog", "cat", 1], ["dog", "cat", -1]]) {
    const w = mk(); w.step(1)
    const zs = w[sleeper], v = w[visitor]
    zs.x = 900; zs.dir = dir; zs.mode = "sleep"; zs.t = 0; zs.until = 200
    v.x = dir > 0 ? 300 : 1500; v.mode = "idle"
    B.visit(v, zs, w.pb(visitor))
    for (let i = 0; i < 30 * 40 && v.mode !== "sleep"; i++) w.step(1)
    assert.strictEqual(v.mode, "sleep", visitor + " lies down next to the sleeping " + sleeper)
    assert.strictEqual(v.dir, -zs.dir, "face to face")
    const head = (p, k) => p.dir > 0 ? [p.x + 15 * k, p.x + 29 * k] : [p.x + 3 * k, p.x + 17 * k]
    const a = head(zs, sizes[sleeper] / 32), c = head(v, sizes[visitor] / 32)
    const overlap = Math.min(a[1], c[1]) - Math.max(a[0], c[0])
    assert(overlap > 0 && overlap <= 16, "heads overlap a little: " + overlap)
  }
  // Whoever set off to the other last stands in front.
  const w = mk(); w.step(1)
  B.visit(w.cat, w.dog, w.pb("cat")); B.visit(w.dog, w.cat, w.pb("dog"))
  assert(w.dog.arrived > w.cat.arrived, "the later visitor is in front")
}
// ---------- Wandering off: off by default; on, the cat is away about half the time, the dog 20% ----------
{
  const p = B.create(400, bounds.floor)
  const pb = { w: 1824, floor: 984, size: 96, ballSize: 36, ledges: [], species: "cat", energy: 0.5 }
  for (let i = 0; i < 30 * 60 * 60 * 2; i++) {
    B.tick(p, 1 / 30, pb, rand)
    assert(!B.OFFSCREEN[p.mode], "with wandering off she never leaves, got " + p.mode)
  }
}
for (const species of ["cat", "dog"]) {
  const p = B.create(400, bounds.floor)
  const pb = { w: 1824, floor: 984, size: 96, ballSize: 36, ledges: [], species, energy: 0.5, wander: true }
  const n = 30 * 60 * 60 * 12
  let away = 0, trips = 0, was = "idle"
  for (let i = 0; i < n; i++) {
    B.tick(p, 1 / 30, pb, rand)
    if (p.mode === "away") {
      away++
      assert(p.x <= -pb.size || p.x >= pb.w + pb.size, "away means fully past the edge: " + p.x)
      if (was !== "away") trips++
    } else if (!B.OFFSCREEN[p.mode]) assert(p.x >= 0 && p.x <= pb.w, p.mode + " off screen at " + p.x)
    was = p.mode
  }
  const want = species === "cat" ? 0.5 : 0.2   // the cat roams far more
  assert(Math.abs(away / n - want) < 0.07, species + " away share " + (away / n).toFixed(2))
  assert(trips > 20, "in many short trips, not a few long ones: " + trips)
}
{
  // A toy calls him back; switching wandering off brings him back too.
  const p = B.create(400, bounds.floor)
  const pb = { w: 1824, floor: 984, size: 96, ballSize: 36, ledges: [], species: "dog", energy: 0.5, wander: true }
  for (let i = 0; i < 30 * 60 * 60 && p.mode !== "away"; i++) B.tick(p, 1 / 30, pb, rand)
  assert.strictEqual(p.mode, "away")
  B.spawnBall(p, pb, rand)
  assert.strictEqual(p.mode, "enter")
  for (let i = 0; i < 30 * 60 && !(p.ball && p.ball.fetched); i++) B.tick(p, 1 / 30, pb, rand)
  assert(p.ball && p.ball.fetched && p.x >= 0 && p.x <= pb.w, "comes back in and fetches it")
  p.ball = null
  for (let i = 0; i < 30 * 60 * 60 && p.mode !== "away"; i++) B.tick(p, 1 / 30, pb, rand)
  assert.strictEqual(p.mode, "away")
  const home = Object.assign({}, pb, { wander: false })
  for (let i = 0; i < 30 * 30 && B.OFFSCREEN[p.mode]; i++) B.tick(p, 1 / 30, home, rand)
  assert(!B.OFFSCREEN[p.mode] && p.x >= 0 && p.x <= pb.w, "wandering off switched off: back on screen, got " + p.mode)
  // A due reminder cuts the trip short.
  for (let i = 0; i < 30 * 60 * 60 && p.mode !== "away"; i++) B.tick(p, 1 / 30, pb, rand)
  B.want(p, "water")
  for (let i = 0; i < 30 * 30 && p.mode !== "ask"; i++) B.tick(p, 1 / 30, pb, rand)
  assert.strictEqual(p.mode, "ask", "comes back in to ask")
}
// ---------- The chase: she bolts off screen (no windows), or up a window ----------
{
  const sizes = { cat: 96, dog: 96 }, floor = 1080 - 96
  const mk = (ledges) => {
    const cat = B.create(600, floor), dog = B.create(1200, floor)
    const pb = species => ({ w: 1824, floor, size: 96, ballSize: 36, ledges, peek: 30, species,
      friend: species === "cat" ? dog : cat, friendSize: 96, energy: 0.9 })
    const step = n => { for (let i = 0; i < n; i++) { B.tick(cat, 1 / 30, pb("cat"), rand); B.tick(dog, 1 / 30, pb("dog"), rand) } }
    return { cat, dog, step }
  }
  {
    const w = mk([]); w.step(1)
    w.cat.mode = w.dog.mode = "idle"
    B.chase(w.dog, w.cat)
    const seen = new Set()
    for (let i = 0; i < 30 * 40; i++) { w.step(1); seen.add(w.cat.mode); seen.add("dog:" + w.dog.mode) }
    for (const m of ["flee", "away", "enter", "dog:chase", "dog:bark", "dog:sniff"]) assert(seen.has(m), "chase never showed " + m)
  }
  {
    const w = mk([{ id: "0x1", x: 200, y: 40, w: 700 }]); w.step(1)
    w.cat.mode = w.dog.mode = "idle"
    B.chase(w.dog, w.cat)
    const seen = new Set()
    for (let i = 0; i < 30 * 30; i++) { w.step(1); seen.add(w.cat.mode); assert(!B.ON_LEDGE[w.dog.mode], "the dog stays down") }
    assert(seen.has("climb") && seen.has("peek"), "the cat escapes up the window")
  }
}
// ---------- Regressions from review ----------
{
  const pb = (extra) => Object.assign({ w: 1824, floor: 984, size: 96, ballSize: 36, ledges: [], species: "cat", energy: 0.5 }, extra)
  // Hours with wandering off don't pile up into one hours-long trip once it is switched on.
  const p = B.create(400, 984)
  for (let i = 0; i < 30 * 60 * 60 * 3; i++) B.tick(p, 1 / 30, pb(), rand)
  for (let i = 0; i < 30 * 60 * 60 && p.mode !== "away"; i++) B.tick(p, 1 / 30, pb({ wander: true }), rand)
  assert.strictEqual(p.mode, "away")
  assert(p.until < 30 * 60, "first trip after switching wander on is short: " + Math.round(p.until) + "s")
  // Called back half past the edge: she walks back in, no jump onto the screen.
  for (const how of ["toy", "switch off"]) {
    const q = B.create(30, 984)
    B.walkTo(q, -96, "leave")
    for (let i = 0; i < 30; i++) B.tick(q, 1 / 30, pb({ wander: true }), rand)
    const x0 = q.x
    assert(x0 < 0, "partly out: " + x0)
    if (how === "toy") B.spawnBall(q, pb({ wander: true }), rand)
    B.tick(q, 1 / 30, pb({ wander: how === "toy" }), rand)
    assert(Math.abs(q.x - x0) < 5, how + ": no jump, " + x0 + " -> " + q.x)
    B.pet(q, pb())
    assert.notStrictEqual(q.mode, "petted", "no petting half off screen")
  }
  // Throwing the ball doesn't turn a walking dog round (that skipped the walk in one step).
  const d = B.create(1000, 984), db = pb({ species: "dog" })
  B.want(d, "water"); B.walkTo(d, 1500); d.nag = true
  B.spawnBall(d, db, rand)
  B.tick(d, 1 / 30, db, rand)
  assert(Math.abs(d.x - 1000) < 10, "no teleport after a throw: " + d.x)
  // A fleeing cat goes up the nearest window, and with wandering off still hides a few seconds.
  const near = { id: "near", x: 500, y: 300, w: 400 }, far = { id: "far", x: 1400, y: 300, w: 400 }
  const cat = B.create(600, 984), dog = B.create(1000, 984)
  B.chase(dog, cat)
  B.tick(cat, 1 / 30, pb({ ledges: [far, near], friend: dog }), rand)
  assert.strictEqual(cat.goal, "near", "flees up the nearest window")
  const c2 = B.create(600, 984), d2 = B.create(1000, 984)
  B.chase(d2, c2)
  let hid = 0
  for (let i = 0; i < 30 * 30; i++) {
    B.tick(c2, 1 / 30, pb({ friend: d2 }), rand); B.tick(d2, 1 / 30, pb({ species: "dog", friend: c2 }), rand)
    if (c2.mode === "away") hid++
  }
  assert(hid / 30 >= 5, "hides a few seconds even with wandering off: " + (hid / 30).toFixed(1) + "s")
}
// ---------- The ball in your hand, and a ball right above her ----------
for (const species of ["cat", "dog"]) {
  const b = { w: 1824, floor: 984, size: 96, ballSize: 36, ledges: [], species, energy: 0.5 }
  // Dragged about: she watches, she doesn't trail it.
  const p = B.create(800, 984)
  B.spawnBall(p, b, rand); p.ball.held = true
  for (let i = 0; i < 30 * 6; i++) {
    p.ball.x = 500 + 800 * Math.sin(Math.PI * i / 180); p.ball.y = 944
    B.tick(p, 1 / 30, b, rand)
    assert(p.mode !== "run" && p.mode !== "carry", species + " chases the ball in your hand: " + p.mode)
  }
  // Tossed straight up over her head: she may shuffle, but never jumps.
  const q = B.create(800, 984)
  B.spawnBall(q, b, rand)
  Object.assign(q.ball, { x: 800 + 48 - 18 + 10, y: 700, vx: 0, vy: -900 })
  q.mode = "idle"; q.t = 0; q.until = 99
  for (let i = 0; i < 30 * 3; i++) {
    const x0 = q.x
    B.tick(q, 1 / 30, b, rand)
    assert(Math.abs(q.x - x0) <= B.RUN_SPEED / 30 + 1, species + " snapped " + (q.x - x0).toFixed(1) + "px in one tick (" + q.mode + ")")
  }
}
console.log("brain ok")
