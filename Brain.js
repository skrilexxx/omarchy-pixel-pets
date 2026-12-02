.pragma library

// Pet behaviour. Pure logic, no QML: Service.qml calls tick() ~30x a second.
// Positions are the sprite's top-left in logical px.
// bounds = { w: max x, floor: resting y, size: sprite size,
//            peek: how far above a window edge the sprite top sits when peeking over it,
//            ledges: [{ id, x, y, w }] window top edges she may peek over,
//            ballSize: yarn ball size,
//            cursor: { x, y } mouse position, or null when it is not on this screen,
//            species: "cat" | "dog" (default "cat"),
//            friend: the other pet's state when two are out, else null; friendSize: its sprite size,
//            wander: true lets them leave the screen on their own now and then (default: they stay) }

// What a species does differently; everything else is shared.
// A cat climbs windows and bats her yarn about. A dog stays on the ground, fetches his ball back
// to where it was thrown from, sniffs along the floor, barks and chases his tail.
// away: the share of the time spent off screen when wandering is on. The cat roams far more than the dog.
var TRAITS = {
  cat: { climbs: true, fetches: false, away: 0.5 },
  dog: { climbs: false, fetches: true, away: 0.2 }
}
function traits(b) {
  return TRAITS[b.species] || TRAITS.cat
}

// Must match the row order / frame counts in tools/make_sprites.py
var ANIMS = {
  idle:    { row: 0, frames: 4, fps: 3 },
  walk:    { row: 1, frames: 6, fps: 10 },
  run:     { row: 1, frames: 6, fps: 16 },
  sit:     { row: 2, frames: 2, fps: 2 },
  sleep:   { row: 3, frames: 4, fps: 2 },
  petted:  { row: 4, frames: 4, fps: 6 },
  held:    { row: 5, frames: 2, fps: 6 },
  fall:    { row: 6, frames: 2, fps: 8 },
  climb:   { row: 7, frames: 4, fps: 4 },
  descend: { row: 7, frames: 4, fps: 4 },
  peekup:  { row: 8, frames: 5, fps: 1.5 },
  peek:    { row: 8, frames: 5, fps: 1.5 },
  peekdown: { row: 8, frames: 5, fps: 1.5 },
  crouch:  { row: 9, frames: 2, fps: 6 },
  pounce:  { row: 10, frames: 2, fps: 8 },
  bat:     { row: 11, frames: 2, fps: 6 },
  groom:   { row: 12, frames: 4, fps: 4 },
  stretch: { row: 13, frames: 3, fps: 2 },
  yawn:    { row: 14, frames: 3, fps: 2 },
  ask:     { row: 16, frames: 2, fps: 2 },
  drink:   { row: 17, frames: 4, fps: 4 },
  eat:     { row: 18, frames: 4, fps: 4 },
  // Wandering off the edge of the screen and coming back, and the chase.
  leave:   { row: 1, frames: 6, fps: 10 },
  away:    { row: 0, frames: 4, fps: 3 },
  enter:   { row: 1, frames: 6, fps: 10 },
  flee:    { row: 1, frames: 6, fps: 18 },
  chase:   { row: 1, frames: 6, fps: 16 },
  // Dog only from here. Rows 20 and up exist only on the dog sheets.
  invite:  { row: 9, frames: 2, fps: 6 },   // play bow, after bringing the ball back
  carry:   { row: 1, frames: 6, fps: 14 },
  spin:    { row: 1, frames: 6, fps: 16 },
  sniff:   { row: 20, frames: 4, fps: 6 },
  bark:    { row: 21, frames: 2, fps: 5 }
}
var YARN_ROW = 15
var YARN_FRAMES = 4
var BUBBLE_ROW = 19   // speech bubble frames: water, food, break
var BUBBLES = { water: 0, food: 1, break: 2 }

var SPEED = 60          // px/s walking
var RUN_SPEED = 150     // px/s chasing the ball
// Modes that move along the floor towards targetX, and how fast.
var PACE = { walk: SPEED, sniff: 35, run: RUN_SPEED, carry: 120, leave: SPEED, enter: SPEED, chase: RUN_SPEED, flee: 190 }
// Of those, the ones that end on arrival and then decide what comes next.
var ARRIVES = { walk: true, sniff: true, leave: true, enter: true, flee: true }
var SPIN_FLIP = 0.16    // s between turns while chasing his tail
// Where the ball cell sits in the 32px frame while carried in the mouth, facing right.
var MOUTH = { x: 17, y: 11 }
var GRAVITY = 1800      // px/s^2
var HANG_CHANCE = 0.15  // share of idle decisions that go for a window
var CLIMB_SPEED = 90    // px/s climbing up / down the front of a window
var PEEK_SPEED = 25     // px/s rising over / sinking below the window edge

// Two pets out: how often an idle decision goes to see the other one, at full energy.
var MEET_CHANCE = 0.1
// What the other pet can be doing for a visit to make sense.
var APPROACHABLE = { idle: true, sit: true, sleep: true, groom: true, yawn: true }
var CHASE_SHARE = 0.3   // of the dog's visits, when he is lively enough, turn into a chase
var CHASE_ENERGY = 0.35 // below this he can't be bothered

// Wandering off: how long she stays on screen between trips; the trip's length follows from it.
var STAY_MIN = 240      // s on screen before wandering off again, at least
var STAY_SPAN = 480     // s more, at random
var OFFSCREEN = { leave: true, away: true, enter: true, flee: true }

var CURSOR_RANGE = 500  // px: how far away she notices the mouse
var NOTICE_RATE = 0.8   // chance per second of noticing a moving mouse nearby
var POUNCE_TIME = 0.5   // s in the air
var POUNCE_HEIGHT = 50  // px
var POUNCE_REACH = 300  // px: longest single pounce
var MAX_POUNCES = 3     // in a row, then she gets bored for a while

var BALL_LIFE = 40      // s before the yarn ball goes away
var BALL_BOUNCE = 0.45
var BALL_FRICTION = 1.5 // rolling slowdown per second on the floor

var NAG_AFTER = 300     // s of asking before she comes over to the mouse

// Modes in which something interesting (ball, mouse) can catch her attention.
var REACTIVE = { idle: true, sit: true, walk: true, run: true, groom: true, yawn: true, sniff: true }
// The trip up a window and back: climb the front (back to the viewer), go over the top edge,
// peek over it from behind, come back over and climb down. Only the part of her between
// clipTop and clipBottom is drawn: the edge hides whatever is on the far side of it.
var ON_LEDGE = { climb: true, peekup: true, peek: true, peekdown: true, descend: true }
var PEEKING = { peekup: true, peek: true, peekdown: true }

function create(x, y) {
  return {
    mode: "idle", x: x, y: y, dir: 1, t: 0, until: 2, vy: 0, targetX: x, goal: null,
    ball: null, lastCursor: null, cursorStill: Infinity, pounces: 0, bored: 0, from: x, to: x,
    clipTop: -Infinity, clipBottom: Infinity,
    then: null,              // what to do once this mode ends: { mode, duration | x, then }
    visiting: false,         // walking over to the other pet
    stay: null, onFor: 0,    // s left before wandering off; s on screen since she came back
    pending: false,          // told to flee; where to is decided on her next tick
    hiding: false,           // away because she fled the dog, not wandering
    arrived: 0,              // when she last came over, for who stands in front
    want: null, nag: false,  // care reminder: "water" | "food" | "break"
    napping: 0               // > 0 while walking to her nap spot = nap length in s
  }
}

// How often Service.qml should tick, in ms. Full rate only while something moves;
// the sprite animates on its own, so a still pet only needs to notice things.
var STILL = { idle: true, sit: true, groom: true, yawn: true, stretch: true, petted: true, peek: true, held: true,
              ask: true, drink: true, eat: true, bark: true, invite: true }
var STROLL = { walk: true, sniff: true, leave: true, enter: true }
function tickInterval(mode, hasBall) {
  if (hasBall) return 33
  if (mode === "sleep" || mode === "away") return 1000
  if (STROLL[mode]) return 50   // 3px a step: one sprite pixel at medium size
  return STILL[mode] ? 250 : 33
}

// Whether Service.qml needs to keep the mouse position fresh.
function watchesCursor(mode) {
  return !!REACTIVE[mode] || mode === "crouch" || mode === "pounce" || mode === "ask"
}

// Roughly x: 70% to 130% of it, so nothing takes the same time twice.
function about(x, rand) {
  return x * (0.7 + 0.6 * rand())
}

function setMode(s, mode, duration) {
  // Whatever interrupts a visit or a queued reaction cancels it.
  s.visiting = false
  s.then = null
  s.mode = mode
  s.t = 0
  s.until = duration
  if (mode !== "walk") s.napping = 0   // anything else on the way cancels the trip
  if (!ON_LEDGE[mode]) s.goal = null
  if (!ON_LEDGE[mode]) {
    s.clipTop = -Infinity
    s.clipBottom = Infinity
  }
}

function walkTo(s, x, mode) {
  s.targetX = x
  s.dir = x < s.x ? -1 : 1
  setMode(s, mode || "walk", Infinity)
}

// Runs a queued { mode, duration } or { mode, x } step, and queues what comes after it.
function run(s, q) {
  if (q.x !== undefined) walkTo(s, q.x, q.mode)
  else setMode(s, q.mode, q.duration)
  s.then = q.then || null
}

// The ledge she is heading for / hanging from, if it still exists and still spans her.
function ledge(s, b) {
  var ls = b.ledges || []
  for (var i = 0; i < ls.length; i++)
    if (ls[i].id === s.goal && ls[i].x <= s.x && s.x + b.size <= ls[i].x + ls[i].w) return ls[i]
  return null
}

// A mouse that moved recently, near the floor, within range.
function cursorNear(s, b) {
  var c = b.cursor
  return !!c && s.cursorStill < 1.5 && c.y >= b.floor - b.size
    && Math.abs(c.x - (s.x + b.size / 2)) < CURSOR_RANGE
}

function pounceAt(s, b) {
  var to = Math.max(0, Math.min(b.w, b.cursor.x - b.size / 2))
  s.from = s.x
  s.to = s.x + Math.max(-POUNCE_REACH, Math.min(POUNCE_REACH, to - s.x))
  if (s.to !== s.x) s.dir = s.to < s.x ? -1 : 1
  setMode(s, "pounce", Infinity)
}

function next(s, b, rand) {
  var m = s.mode
  if (s.then) return run(s, s.then)
  if (m === "walk" && s.visiting) {
    var near = friend(b)
    return near && Math.abs(near.x - s.x) < Math.max(b.size, b.friendSize || 0) * 1.5 ? meet(s, near, b, rand) : setMode(s, "idle", 1)
  }
  if (m === "drink" || m === "eat") return setMode(s, "petted", 1.5)
  if (m === "leave") return setMode(s, "away", s.want ? 0 : s.awayFor)
  if (m === "away") {
    if (s.want) {   // something to ask for: straight back in
      s.stay = STAY_MIN + rand() * STAY_SPAN
      return comeBack(s, b, 0, rand())
    }
    // Each keeps its own hours: not back in on the other's heels.
    if (b.friend && b.friend.mode === "enter") return setMode(s, "away", 20 + rand() * 60)
    s.stay = STAY_MIN + rand() * STAY_SPAN
    return comeBack(s, b, rand(), rand())
  }
  if (s.want && s.goal === null) {
    if (m !== "ask") return setMode(s, "ask", NAG_AFTER)
    s.nag = true   // ignored for a while: go over to the mouse and ask there
    return walkTo(s, b.cursor ? Math.max(0, Math.min(b.w, b.cursor.x - b.size / 2)) : rand() * b.w)
  }
  if (m === "petted") return setMode(s, "sit", 3 + rand() * 5)
  if (m === "walk" && s.napping > 0) return setMode(s, "sleep", s.napping)   // reached her nap spot
  if ((m === "walk" || m === "flee") && s.goal !== null) {
    var l = ledge(s, b)
    setMode(s, "climb", Infinity)
    if (l) s.clipTop = l.y
    return
  }
  if (m === "flee") {   // strolls back in a little later as if nothing happened
    setMode(s, "away", 6 + rand() * 8)
    s.hiding = true
    return
  }
  if (m === "sleep") return setMode(s, "stretch", 1.5)
  if (m === "crouch") return cursorNear(s, b) ? pounceAt(s, b) : setMode(s, "idle", 1)
  if (m === "bat") return setMode(s, "idle", 0.3)
  if (m !== "idle" && m !== "sit") return setMode(s, "idle", 1 + rand() * 3)
  if (s.stay <= 0 && b.wander) {
    // Nor out right behind the other: if it has just gone, hang about a little longer.
    var o = b.friend
    if (o && (o.mode === "leave" || (o.mode === "away" && o.t < 90))) s.stay = 30 + rand() * 120
    else return leave(s, b, rand)
  }
  var ls = b.ledges || []
  if (traits(b).climbs && ls.length && rand() < HANG_CHANCE) {
    var l = ls[Math.floor(rand() * ls.length)]
    walkTo(s, l.x + rand() * (l.w - b.size))
    s.goal = l.id
    return
  }
  // energy 0 = lazy (naps a lot), 1 = playful (walks a lot, short naps)
  var e = b.energy === undefined ? 0.5 : b.energy
  var walk = 0.25 + 0.3 * e
  var tired = (1 - e) * (1 - e)
  var sleep = 0.03 + 0.35 * tired
  var dog = b.species === "dog"
  var f = friend(b)
  if (f && rand() < MEET_CHANCE * e) {
    if (dog && e > CHASE_ENERGY && f.mode !== "sleep" && rand() < CHASE_SHARE) return chase(s, f)
    return visit(s, f, b)
  }
  // Sitting, grooming and yawning take 0.4 of the decisions for either species. A dog spends
  // part of that barking and chasing his tail instead, the more the livelier he is, so the
  // walk and sleep shares, and with them the energy slider and day cycle, work the same for both.
  var antics = dog ? 0.05 * e : 0
  var sit = dog ? 0.26 - 2 * antics : 0.2
  var groom = dog ? 0.08 : 0.12
  var yawn = dog ? 0.06 : 0.08
  var r = rand()
  if (r < walk) walkTo(s, rand() * b.w, dog && rand() < 0.4 ? "sniff" : "walk")
  else if ((r -= walk) < sit) setMode(s, "sit", 3 + rand() * 5)
  else if ((r -= sit) < groom) setMode(s, "groom", 3 + rand() * 3)
  else if ((r -= groom) < yawn) yawnTogether(s, f, rand)
  else if ((r -= yawn) < antics) setMode(s, "bark", about(1.2, rand))
  else if ((r -= antics) < antics) setMode(s, "spin", 1.5 + rand() * 2)
  else if ((r -= antics) < sleep) {
    // Naps are nicer next to someone already asleep.
    if (f && f.mode === "sleep" && rand() < 0.7) visit(s, f, b)
    else goNap(s, b, rand, tired)
  }
  else setMode(s, "idle", 1 + rand() * 3)
}

// Naps can last a set time (b.napSeconds, 0 = random length from energy)
// and happen at a fixed edge (b.napSpot "left" | "right", "" = wherever she is).
function goNap(s, b, rand, tired) {
  var length = b.napSeconds > 0 ? b.napSeconds * (0.85 + rand() * 0.3)
    : (20 + rand() * 40) * (0.5 + 2 * tired)
  var spot = b.napSpot === "left" ? 0 : b.napSpot === "right" ? b.w : null
  if (spot === null || Math.abs(s.x - spot) < 1) return setMode(s, "sleep", length)
  walkTo(s, spot)
  s.napping = length
}

// ---------- Two pets ----------
// The other pet, if it is somewhere a visit makes sense.
function friend(b) {
  var f = b.friend
  return f && APPROACHABLE[f.mode] && f.goal === null ? f : null
}

// Whoever came last stands in front: Service.qml stacks the pets by this. Counted up when one
// sets off to the other, while the two are still apart, so the change of order is never seen as a jump.
var arrivals = 0
function arrive(s) {
  s.arrived = ++arrivals
}

function visit(s, f, b) {
  arrive(s)
  if (f.mode === "sleep") {
    // Cuddle up: come in on the side her head is on, so the two lie face to face with the heads
    // just overlapping. In the sleep frame the head spans columns 15..29 (3..17 when flipped).
    var k = b.size / 32, kf = (b.friendSize || b.size) / 32
    var cx = f.dir > 0 ? f.x + 26 * kf - 3 * k : f.x + 6 * kf - 29 * k
    if (cx >= 0 && cx <= b.w) {
      walkTo(s, cx)
      s.visiting = true
      return
    }
  }
  // Positions are top-left corners and the two may differ in size: stand beside, not on top.
  var x = s.x < f.x ? f.x - b.size * 0.75 : f.x + (b.friendSize || b.size) * 0.75
  walkTo(s, Math.max(0, Math.min(b.w, x)))
  s.visiting = true
}

// Arrived next to the other pet. The pair is always one cat and one dog, so the visitor's
// species says what both do: nap side by side, sit together, or play
// (the dog bows and gets a paw on the nose; the cat taps first and gets a bow back).
function meet(s, f, b, rand) {
  s.dir = f.x < s.x ? -1 : 1
  if (f.mode === "sleep") return setMode(s, "sleep", Math.max(10, f.until - f.t))
  f.dir = -s.dir
  if (rand() < 0.4) {
    setMode(s, "sit", 3 + rand() * 3)
    setMode(f, "sit", 3 + rand() * 3)
  } else if (b.species === "dog") {
    setMode(s, "invite", about(1.6, rand))
    s.then = { mode: rand() < 0.7 ? "spin" : "bark", duration: about(1.2, rand) }
    setMode(f, "sit", about(1, rand))
    f.then = { mode: "bat", duration: 0.6 }
  } else {
    setMode(s, "bat", 0.6)
    s.then = { mode: rand() < 0.7 ? "sit" : "groom", duration: about(3, rand) }
    setMode(f, "sit", about(0.6, rand))
    f.then = { mode: "invite", duration: about(1.4, rand) }
  }
}

// The dog goes for the cat. Where she runs to is hers to decide, on her next tick.
function chase(s, f) {
  setMode(f, "flee", Infinity)
  f.pending = true
  s.dir = f.x < s.x ? -1 : 1
  s.targetX = f.x
  setMode(s, "chase", 20)
}

// Up the nearest window if she may climb, else out past the screen edge away from him.
function planFlee(s, b) {
  s.pending = false
  var ls = traits(b).climbs ? (b.ledges || []) : []
  var l = null, best = Infinity
  for (var i = 0; i < ls.length; i++) {
    var at = Math.max(ls[i].x, Math.min(ls[i].x + ls[i].w - b.size, s.x))
    if (Math.abs(at - s.x) < best) { best = Math.abs(at - s.x); l = ls[i] }
  }
  if (l) {
    walkTo(s, Math.max(l.x, Math.min(l.x + l.w - b.size, s.x)), "flee")
    s.goal = l.id
    return
  }
  var from = b.friend ? b.friend.x : s.x
  walkTo(s, s.x < from ? -b.size : b.w + b.size, "flee")
}

// ---------- Wandering off ----------
// Walks out past the nearer screen edge. How long she stays away follows from how long she was
// here, so the share of time away holds whatever she got up to in between.
function leave(s, b, rand) {
  walkTo(s, s.x < b.w / 2 ? -b.size : b.w + b.size, "leave")
  var share = traits(b).away
  s.awayFor = about(s.onFor * share / (1 - share), rand)
}

// Walks back in, usually on the side she left by, to somewhere in the nearer third of the screen.
function comeBack(s, b, r1, r2) {
  arrive(s)
  var left = (s.x < b.w / 2) === (r1 < 0.7)
  s.x = left ? -b.size : b.w + b.size
  walkTo(s, left ? b.w * (0.05 + 0.3 * r2) : b.w * (0.95 - 0.3 * r2), "enter")
  s.onFor = 0
  s.hiding = false
}

// Called back while on her way out: she turns round and walks back in, rather than popping
// back onto the screen in one step.
function turnBack(s, b) {
  walkTo(s, Math.max(0, Math.min(b.w, s.x)), "enter")
}

// A toy given calls her back: she turns round, or comes in again on the side she left by.
function callBack(s, b, rand) {
  if (s.mode !== "leave" && s.mode !== "away") return
  if (s.mode === "leave") turnBack(s, b)
  else comeBack(s, b, 0, rand())
  s.stay = about(STAY_MIN, rand)   // and she stays to play
}

// One yawns, and about half the time the other, if awake, yawns a moment later.
// Now and then both lie down for a nap after it.
function yawnTogether(s, f, rand) {
  setMode(s, "yawn", 1.5)
  if (!f || f.mode === "sleep" || rand() >= 0.5) return
  var nap = rand() < 0.25
  if (nap) s.then = { mode: "sleep", duration: 30 + rand() * 30 }
  setMode(f, "sit", 0.6 + rand() * 0.6)
  f.then = { mode: "yawn", duration: 1.5, then: nap ? { mode: "sleep", duration: 30 + rand() * 30 } : null }
}

// Ball first, then the mouse. May switch her into run / bat / crouch.
function distract(s, b, rand, dt) {
  if (!REACTIVE[s.mode] || s.goal !== null || s.want) return
  var o = s.ball
  // In your hand: she watches it (and turns to it, unless she is on the move) and goes for it once
  // it is let go. Chasing it here had her trail every drag and stand right under it.
  if (o && o.held) {
    if (s.mode === "run") setMode(s, "idle", 1)
    if (!PACE[s.mode]) s.dir = o.x + b.ballSize / 2 < s.x + b.size / 2 ? -1 : 1
    return
  }
  // A ball he already brought back lies there until it is thrown again.
  if (o && !o.fetched) {
    var gap = o.x + b.ballSize / 2 - (s.x + b.size / 2)
    var low = o.y >= b.floor + b.size - b.ballSize - b.size * 0.3
    if (Math.abs(gap) < b.size * 0.5 && low && !o.held && traits(b).fetches) {
      o.carried = true
      o.vx = o.vy = 0
      o.life = BALL_LIFE
      walkTo(s, Math.max(0, Math.min(b.w, o.home - b.size / 2)), "carry")
    } else if (Math.abs(gap) < b.size * 0.5 && low && !o.held) {
      s.dir = gap < 0 ? -1 : 1
      o.vx = s.dir * (250 + rand() * 300)
      o.vy = -(150 + rand() * 350)
      setMode(s, "bat", 0.4)
    } else {
      if (s.mode !== "run") setMode(s, "run", Infinity)
      s.dir = gap < 0 ? -1 : 1
      // Stop a little short of it; already that close (it is above her, or in the air next to her),
      // stay put: a spot behind her would count as reached and snap her back to it.
      var to = s.x + gap - s.dir * b.size * 0.3
      s.targetX = Math.max(0, Math.min(b.w, (to - s.x) * s.dir > 0 ? to : s.x))
    }
    return
  }
  if (s.mode === "run") return setMode(s, "idle", 1)
  if (s.bored <= 0 && cursorNear(s, b) && rand() < NOTICE_RATE * dt) {
    s.dir = b.cursor.x < s.x + b.size / 2 ? -1 : 1
    s.pounces = 0
    setMode(s, "crouch", 0.8 + rand() * 0.8)
  }
}

function watchCursor(s, b, dt) {
  var c = b.cursor, l = s.lastCursor
  if (c && l && Math.abs(c.x - l.x) + Math.abs(c.y - l.y) > 3) s.cursorStill = 0
  else s.cursorStill += dt
  s.lastCursor = c ? { x: c.x, y: c.y } : null
  if (s.bored > 0) s.bored -= dt
}

function moveBall(s, b, dt) {
  var o = s.ball
  if (!o) return
  o.life -= dt
  if (o.life <= 0) {
    s.ball = null
    return
  }
  if (o.carried && s.mode !== "carry") o.carried = false   // picked up, dropped, or no longer a dog
  if (o.held) {   // in the user's hand: wherever it is let go is where a dog brings it back to
    o.carried = o.fetched = false
    o.home = o.x + b.ballSize / 2
    return
  }
  if (o.carried) {
    var k = b.size / 32
    o.x = s.x + (s.dir > 0 ? MOUTH.x : 32 - MOUTH.x - 12) * k
    o.y = s.y + MOUTH.y * k
    return
  }
  var floor = b.floor + b.size - b.ballSize
  var maxX = b.w + b.size - b.ballSize
  o.vy += GRAVITY * dt
  o.x += o.vx * dt
  o.y += o.vy * dt
  o.roll += o.vx * dt
  if (o.y >= floor) {
    o.y = floor
    o.vy = Math.abs(o.vy) > 120 ? -o.vy * BALL_BOUNCE : 0
    o.vx *= Math.exp(-BALL_FRICTION * dt)
  } else if (o.y < 0) {
    o.y = 0
    o.vy = Math.abs(o.vy) * BALL_BOUNCE
  }
  if (o.x < 0) {
    o.x = 0
    o.vx = Math.abs(o.vx) * 0.7
  } else if (o.x > maxX) {
    o.x = maxX
    o.vx = -Math.abs(o.vx) * 0.7
  }
}

function tick(s, dt, b, rand) {
  if (s.stay === null) s.stay = STAY_MIN + rand() * STAY_SPAN
  if (b.wander && !OFFSCREEN[s.mode]) {
    s.stay -= dt
    s.onFor += dt
  }
  // Wandering switched off: whoever is on the way out turns round, whoever is out comes back
  // (not a cat hiding from the dog: that is a short wait anyway).
  if (!b.wander) {
    if (s.mode === "leave") turnBack(s, b)
    else if (s.mode === "away" && !s.hiding) s.until = Math.min(s.until, s.t)
  }
  watchCursor(s, b, dt)
  moveBall(s, b, dt)
  if (s.mode === "held") return s
  if (s.mode === "fall") {
    s.vy += GRAVITY * dt
    s.y += s.vy * dt
    if (s.y >= b.floor) {
      s.y = b.floor
      setMode(s, "idle", 1)
    }
  } else if (ON_LEDGE[s.mode]) {
    var l = ledge(s, b)
    if (!l) drop(s)   // window closed or moved: she is suddenly in plain sight, and falls
    else climbStep(s, b, l, dt, rand)
  } else if (s.mode === "pounce") {
    s.t += dt
    var p = Math.min(1, s.t / POUNCE_TIME)
    s.x = s.from + (s.to - s.from) * p
    s.y = b.floor - 4 * POUNCE_HEIGHT * p * (1 - p)
    if (p >= 1) {
      s.y = b.floor
      s.pounces++
      if (s.pounces < MAX_POUNCES && cursorNear(s, b)) setMode(s, "crouch", 0.4 + rand() * 0.6)
      else {
        s.bored = 15 + rand() * 15
        setMode(s, "sit", 2 + rand() * 3)
      }
    }
  } else {
    s.y = b.floor
    s.t += dt
    if (s.mode === "flee" && s.pending) planFlee(s, b)
    if (s.mode === "chase") {
      var q = b.friend
      if (q && q.mode === "flee") {
        s.dir = q.x < s.x ? -1 : 1
        s.targetX = Math.max(0, Math.min(b.w, q.x))
      } else {   // she got away: bark after her, then sniff off
        setMode(s, "bark", about(2.5, rand))
        s.then = { mode: "sniff", x: Math.max(0, Math.min(b.w, s.x - s.dir * (150 + rand() * 300))) }
      }
    }
    distract(s, b, rand, dt)
    if (s.mode === "carry" && !(s.ball && s.ball.carried)) setMode(s, "idle", 0.5)   // lost the ball on the way
    // A spot past the screen edge can't be reached; without this she would walk on the spot for it.
    if (PACE[s.mode] && !OFFSCREEN[s.mode]) s.targetX = Math.max(0, Math.min(b.w, s.targetX))
    if (PACE[s.mode]) {
      s.x += s.dir * PACE[s.mode] * dt
      if ((s.targetX - s.x) * s.dir <= 0) {
        s.x = s.targetX   // no overshoot: a hang spot must stay inside its window
        if (ARRIVES[s.mode]) s.t = s.until = 0
        else if (s.mode === "carry") deliver(s, rand)
      }
    } else if (s.mode === "spin") {
      s.dir = Math.floor(s.t / SPIN_FLIP) % 2 ? -1 : 1
    } else if (s.mode === "crouch") {
      if (!cursorNear(s, b)) setMode(s, "idle", 1)   // the mouse got away
      else s.dir = b.cursor.x < s.x + b.size / 2 ? -1 : 1
    }
    if (s.t >= s.until) next(s, b, rand)
  }
  if (!OFFSCREEN[s.mode]) s.x = Math.max(0, Math.min(b.w, s.x))
  return s
}

function climbStep(s, b, l, dt, rand) {
  s.t += dt
  var top = l.y - b.peek
  if (s.mode === "climb") {
    s.y -= CLIMB_SPEED * dt
    if (s.y + b.size <= l.y) {   // all the way over the edge
      s.y = l.y
      setMode(s, "peekup", Infinity)
    }
  } else if (s.mode === "peekup") {
    s.y -= PEEK_SPEED * dt
    if (s.y <= top) {
      s.y = top
      setMode(s, "peek", 6 + rand() * 9)
    }
  } else if (s.mode === "peek") {
    s.y = top
    if (s.t >= s.until) setMode(s, "peekdown", Infinity)
  } else if (s.mode === "peekdown") {
    s.y += PEEK_SPEED * dt
    if (s.y >= l.y) {   // back over the edge to the front
      s.y = l.y - b.size
      setMode(s, "descend", Infinity)
    }
  } else {
    s.y += CLIMB_SPEED * dt
    if (s.y >= b.floor) {
      s.y = b.floor
      setMode(s, "idle", 1 + rand() * 2)
    }
  }
  if (PEEKING[s.mode]) {
    s.clipTop = -Infinity
    s.clipBottom = l.y
  } else if (ON_LEDGE[s.mode]) {
    s.clipTop = l.y
    s.clipBottom = Infinity
  }
}

// Floor modes she can drop to come and ask for something.
var CALM = { idle: true, sit: true, walk: true, run: true, groom: true, yawn: true, sleep: true, stretch: true, petted: true }

// A care reminder (or null to cancel). She asks as soon as she's free.
function want(s, kind) {
  s.want = kind
  s.nag = false
  if (kind && CALM[s.mode]) {
    s.goal = null
    setMode(s, "ask", NAG_AFTER)
  } else if (kind && s.mode === "away") s.until = 0   // off screen: cut the trip short and come ask
  else if (!kind && s.mode === "ask") setMode(s, "idle", 1)
}

function pet(s, b) {
  if (OFFSCREEN[s.mode]) return   // on her way out or in, maybe half past the edge
  if (s.want && !ON_LEDGE[s.mode] && s.mode !== "held" && s.mode !== "fall" && s.mode !== "pounce") {
    var w = s.want
    s.want = null
    s.nag = false
    if (w === "water") setMode(s, "drink", 4)
    else if (w === "food") setMode(s, "eat", 5)
    else {
      setMode(s, "idle", 0.5)
      spawnBall(s, b)
    }
  } else if (s.mode === "peekup" || s.mode === "peek") setMode(s, "peekdown", Infinity)   // ducks
  else if (!ON_LEDGE[s.mode] && s.mode !== "held" && s.mode !== "fall") setMode(s, "petted", 1.5)
}

function grab(s) {
  setMode(s, "held", Infinity)
}

function drop(s) {
  s.vy = 0
  setMode(s, "fall", Infinity)
}

// Drops the ball at his feet, play-bows and barks for another throw.
function deliver(s, rand) {
  var o = s.ball
  o.carried = false
  o.fetched = true
  o.vx = s.dir * 60
  o.vy = -120
  // Mostly a bow and a bark; sometimes just one of the two.
  var r = rand()
  var bark = { mode: "bark", duration: about(0.8, rand) }
  if (r < 0.2) return run(s, bark)
  setMode(s, "invite", about(1, rand))
  s.then = r < 0.8 ? bark : null
}

// Drops a yarn ball just in front of her (replacing any existing one).
// For a fetcher it is thrown from where he stands, towards the roomier side of the screen.
function spawnBall(s, b, rand) {
  callBack(s, b, rand || Math.random)
  var far = traits(b).fetches
  // Thrown to the roomier side, unless he is on the move: turning him round mid-walk would skip the walk.
  if (far && !PACE[s.mode]) s.dir = s.x < b.w / 2 ? 1 : -1
  var x = s.x + b.size / 2 + s.dir * b.size * 0.8 - b.ballSize / 2
  s.ball = {
    x: Math.max(0, Math.min(b.w + b.size - b.ballSize, x)),
    y: b.floor + b.size - b.ballSize - 150,
    vx: s.dir * (far ? 520 : 80), vy: far ? -350 : 0, roll: 0, life: BALL_LIFE, held: false,
    carried: false, fetched: false, home: s.x + b.size / 2
  }
}

function yarnFrame(o, ballSize) {
  var f = Math.floor(o.roll / (ballSize / 2)) % YARN_FRAMES
  return f < 0 ? f + YARN_FRAMES : f
}

// ---------- Time of day ----------
// How lively a cat is at a given hour (0..24, fractional), 0 = asleep, 1 = bouncing off the walls.
var DAY_CURVE = [[0, 0.05], [5, 0.05], [7, 0.25], [9, 0.9], [12, 0.75], [14, 0.55], [17, 0.6],
                 [19, 0.4], [21, 0.2], [23, 0.07], [24, 0.05]]

function timeEnergy(hour) {
  var h = ((hour % 24) + 24) % 24
  for (var i = 1; i < DAY_CURVE.length; i++) {
    var a = DAY_CURVE[i - 1], z = DAY_CURVE[i]
    if (h <= z[0]) return a[1] + (z[1] - a[1]) * (h - a[0]) / (z[0] - a[0])
  }
  return DAY_CURVE[0][1]
}

// The energy slider is her personality; the time of day moves her around it.
function effectiveEnergy(base, hour) {
  return Math.max(0, Math.min(1, timeEnergy(hour) + (base - 0.5) * 0.6))
}

function dayPhase(hour) {
  var h = ((hour % 24) + 24) % 24
  if (h >= 21 || h < 5) return "Night: mostly sleeping"
  if (h < 8) return "Early morning: sleeping in"
  if (h < 12) return "Morning: full of energy"
  if (h < 17) return "Afternoon: taking it steady"
  return "Evening: getting sleepy"
}
