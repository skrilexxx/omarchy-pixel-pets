import QtQuick
import Quickshell
import Quickshell.Wayland
import Quickshell.Hyprland
import Quickshell.Io
import "Brain.js" as Brain

Item {
  id: root

  // Settings, edited from the bar panel (Panel.qml) and saved to disk.
  readonly property alias settings: store
  // store.species is "cat", "dog" or "both". Each species keeps its own name, coat and size.
  function active(species) { return store.species === species || store.species === "both" }
  function nameOf(species) { return species === "dog" ? store.dogName : store.name }
  function spriteUrlOf(species) {
    return Qt.resolvedUrl("sprites/" + species + "-" + (species === "dog" ? store.dogCoat : store.coat) + ".png")
  }
  // Screen pixels per sprite pixel.
  function scaleOf(species) {
    return ({ small: 2, medium: 3, large: 4 })[species === "dog" ? store.dogSize : store.size] || 3
  }

  // Local time as a fractional hour, refreshed every minute, for the day cycle.
  property real hour: 0
  function updateHour() {
    var d = new Date()
    hour = d.getHours() + d.getMinutes() / 60
  }
  Timer {
    interval: 60000
    running: true
    repeat: true
    triggeredOnStart: true
    onTriggered: { root.updateHour(); root.remind() }
  }

  // Care reminders: when a need is overdue a pet sits and asks for it until you click it.
  // With both out they take turns.
  property var lastServed: ({ water: Date.now(), food: Date.now(), break: Date.now() })
  property int asker: 0
  function remind() {
    if (!store.reminders || !store.shown || idle.isIdle) return
    var out = win.views.filter(v => v.active && v.brain)
    if (!out.length || out.some(v => v.brain.want)) return
    var mins = { water: store.waterMinutes, food: store.foodMinutes, break: store.breakMinutes }
    var now = Date.now(), due = null, most = 0
    for (var k in mins) {
      var over = now - lastServed[k] - mins[k] * 60000
      if (over >= 0 && over >= most) { due = k; most = over }
    }
    if (!due) return
    asker = (asker + 1) % out.length
    win.hurry()
    Brain.want(out[asker].brain, due)
  }
  function forget() {
    var now = Date.now()
    lastServed = { water: now, food: now, break: now }
    win.each(brain => Brain.want(brain, null))
  }
  // Away for 5+ minutes (idle, locked, asleep): start counting again from when you're back.
  IdleMonitor {
    id: idle
    timeout: 300
    onIsIdleChanged: if (!isIdle) root.forget()
  }

  function giveBall(species) {
    var view = species === "dog" ? dogView : catView
    if (!view.brain || !store.shown) return
    win.hurry()
    Brain.spawnBall(view.brain, win.boundsFor(view))
    view.sync()
  }

  FileView {
    path: Quickshell.env("HOME") + "/.config/omarchy/pixel-pets.json"
    watchChanges: true
    onFileChanged: reload()
    onAdapterUpdated: writeAdapter()
    onLoadFailed: error => { if (error === FileViewError.FileNotFound) writeAdapter() }

    JsonAdapter {
      id: store
      property string name: "Mochi"
      property string species: "cat"   // "cat" | "dog" | "both"
      property string coat: "orange"
      property string dogName: "Taro"
      property string dogCoat: "golden"
      property string size: "medium"
      property string dogSize: "medium"
      property real energy: 0.5
      property bool shown: true
      property bool chaseMouse: true
      property bool hangOnWindows: true
      property bool dayCycle: true
      property bool wander: false   // now and then they leave the screen for a while
      property bool reminders: true
      property int waterMinutes: 45
      property int foodMinutes: 240
      property int breakMinutes: 60
      // Output name to pin her to (e.g. "DP-2"); empty = let the compositor pick.
      property string monitor: ""
      property string napSpot: ""   // "", "left", "right"
      property int napMinutes: 0    // 0 = random length from energy
      onRemindersChanged: if (!reminders) root.forget()
    }
  }

  PanelWindow {
    id: win

    readonly property var views: [catView, dogView]

    // How often the pets are ticked, in ms: as often as the one who needs it most (Brain.tickInterval).
    // Anything done to a pet from outside the tick calls hurry(), so the answer shows at once.
    property int pace: 33
    function hurry() { pace = 33 }

    // What a pet's brain gets to know about the world, built fresh for each tick.
    function boundsFor(view) {
      var other = view === catView ? dogView : catView
      return {
        w: width - view.size,
        floor: height - view.size,
        size: view.size,
        peek: 10 * view.px,   // rows of the peek frame above the edge (PEEK_EDGE in make_sprites.py)
        ledges: store.hangOnWindows ? ledges : [],
        ballSize: view.ballSize,
        cursor: store.chaseMouse ? cursor : null,
        species: view.species,
        friend: other.active ? other.brain : null,
        friendSize: other.size,
        wander: store.wander,
        napSpot: store.napSpot,
        napSeconds: store.napMinutes * 60,
        energy: store.dayCycle ? Brain.effectiveEnergy(store.energy, root.hour) : store.energy
      }
    }

    // Calls fn(brain) for every pet that is out.
    function each(fn) {
      hurry()
      for (var i = 0; i < views.length; i++)
        if (views[i].active && views[i].brain) fn(views[i].brain)
    }

    // Mouse position in this window's coordinates, or null when it is on another screen.
    // Read straight from Hyprland's request socket: no process per poll.
    property var cursor: null
    Socket {
      id: cursorSocket
      path: Hyprland.requestSocketPath
      parser: SplitParser {
        splitMarker: ""
        onRead: data => {
          // Hang up ourselves: if Hyprland closes first, Quickshell logs a warning per poll.
          cursorSocket.connected = false
          var m = /(-?\d+),\s*(-?\d+)/.exec(data)
          var mon = Hyprland.monitorFor(win.screen)
          if (!m || !mon) return
          var x = Number(m[1]) - mon.x, y = Number(m[2]) - mon.y
          win.cursor = x >= 0 && y >= 0 && x < win.width && y < win.height ? { x: x, y: y } : null
        }
      }
      onConnectedChanged: if (connected) { write("cursorpos"); flush() }
    }
    Timer {
      interval: 100
      repeat: true
      // Only while she could react to it.
      running: store.shown && store.chaseMouse && (catView.watching || dogView.watching)
      onRunningChanged: if (!running) win.cursor = null
      onTriggered: if (!cursorSocket.connected) cursorSocket.connected = true
    }

    // Top edges of the windows visible on this monitor, in this window's coordinates.
    property var ledges: []
    function refreshLedges() {
      var out = []
      var mon = Hyprland.monitorFor(win.screen)
      var ws = mon ? mon.activeWorkspace : null
      if (ws && !ws.hasFullscreen) {
        var tops = Hyprland.toplevels.values
        for (var i = 0; i < tops.length; i++) {
          var o = tops[i].lastIpcObject
          if (!o || !o.at || !o.size || o.hidden || !o.workspace || o.workspace.id !== ws.id) continue
          if (o.size[0] < catView.size || o.size[1] < catView.size * 1.5) continue
          out.push({ id: o.address, x: o.at[0] - mon.x, y: o.at[1] - mon.y, w: o.size[0] })
        }
      }
      ledges = out
    }

    // Hyprland sends no event when a tile is resized, so poll as well as listen.
    // Only while windows matter: a shown cat that may climb.
    readonly property bool climbing: store.shown && store.hangOnWindows && root.active("cat")
    onClimbingChanged: if (!climbing) ledges = []
    Connections {
      target: Hyprland
      enabled: win.climbing
      function onRawEvent(event) { Hyprland.refreshToplevels() }
    }
    Timer {
      interval: 1000
      running: win.climbing
      repeat: true
      triggeredOnStart: true
      onTriggered: { Hyprland.refreshToplevels(); win.refreshLedges() }
    }

    visible: store.shown
    screen: Quickshell.screens.find(s => s.name === store.monitor) || null
    anchors { top: true; bottom: true; left: true; right: true }
    color: "transparent"
    exclusionMode: ExclusionMode.Ignore
    WlrLayershell.namespace: "pixel-pets"
    WlrLayershell.layer: WlrLayer.Top
    WlrLayershell.keyboardFocus: WlrKeyboardFocus.None
    // Only the pets and their toys take input; everything else clicks through to the apps below.
    // Only a pet's visible part takes clicks. Explicit geometry rather than `item:` a child of the pet:
    // a Region only follows its own item's x/y, so a nested item leaves the region behind when she walks.
    mask: Region {
      x: catView.body.x
      y: catView.body.y + catView.body.shownTop
      width: catView.active && catView.body.shownHeight > 0 ? catView.body.width : 0
      height: catView.body.shownHeight
      Region { item: catView.toy }
      Region {
        x: dogView.body.x
        y: dogView.body.y + dogView.body.shownTop
        width: dogView.active && dogView.body.shownHeight > 0 ? dogView.body.width : 0
        height: dogView.body.shownHeight
      }
      Region { item: dogView.toy }
    }

    // Ticked as fast as the pet that needs it most; sprites animate on their own clock.
    Timer {
      interval: win.pace
      running: store.shown && win.width > 0 && win.height > 0
      repeat: true
      onTriggered: {
        var dt = interval / 1000, pace = 1000, out = win.views.filter(v => v.active)
        for (var i = 0; i < out.length; i++) {
          var view = out[i], b = win.boundsFor(view)
          // Two pets start apart, either side of the middle.
          if (!view.brain) view.brain = Brain.create(b.w * (out.length > 1 ? 0.35 + 0.3 * i : 0.5), b.floor)
          // Windows can vanish under her at any moment, so recheck every tick while she is on one.
          if (view.brain.goal !== null) { win.refreshLedges(); b = win.boundsFor(view) }
          Brain.tick(view.brain, dt, b, Math.random)
          view.sync()
          pace = Math.min(pace, Brain.tickInterval(view.brain.mode, view.brain.ball !== null))
        }
        win.pace = pace
      }
    }

    PetView { id: catView; species: "cat" }
    PetView { id: dogView; species: "dog" }
  }

  // One pet with its name tag, speech bubble and toy, in the window's coordinates.
  component PetView: Item {
    id: view

    required property string species
    readonly property int px: root.scaleOf(species)
    readonly property int size: 32 * px
    readonly property int ballSize: 12 * px
    readonly property bool active: root.active(species)
    // Brain state; created by the tick once the window has a size, dropped when the pet is put away.
    property var brain: null
    readonly property bool watching: brain !== null && Brain.watchesCursor(pet.mode)
    readonly property string spriteUrl: root.spriteUrlOf(species)
    readonly property string name: root.nameOf(species)
    readonly property alias body: pet
    readonly property alias toy: ball

    anchors.fill: parent
    visible: active
    onActiveChanged: if (!active) { brain = null; ball.shown = false }

    function sync() {
      pet.x = Math.round(brain.x)
      pet.y = Math.round(brain.y)
      pet.dir = brain.dir
      pet.mode = brain.mode
      z = brain.arrived   // the one who came over last stands in front
      pet.want = brain.want || ""
      pet.nag = brain.nag
      // On a window, the top edge hides whatever part of her is on the far side of it.
      var top = Math.max(0, Math.min(view.size, Math.round(brain.clipTop - brain.y)))
      var bottom = Math.max(top, Math.min(view.size, Math.round(brain.clipBottom - brain.y)))
      pet.shownTop = top
      pet.shownHeight = bottom - top
      if (brain.ball) {
        ball.x = Math.round(brain.ball.x)
        ball.y = Math.round(brain.ball.y)
        ball.frame = Brain.yarnFrame(brain.ball, view.ballSize)
      }
      ball.shown = brain.ball !== null
    }

    Item {
      id: pet

      property string mode: "idle"
      property string want: ""
      property bool nag: false
      property int dir: 1
      property int shownTop: 0
      property int shownHeight: view.size
      readonly property var anim: Brain.ANIMS[mode]

      width: view.size
      height: view.size

      // The visible part of her, which is also all that takes clicks.
      Item {
        id: shownPart
        y: pet.shownTop
        width: view.size
        height: pet.shownHeight
        clip: true
        // See-through while climbing over a window, so she doesn't distract from what's on it.
        opacity: pet.mode === "climb" || pet.mode === "descend" ? 0.4 : 1

        Behavior on opacity {
          NumberAnimation { duration: 600; easing.type: Easing.InOutQuad }
        }

        // The whole sheet, slid behind a one-frame window. Not AnimatedSprite: that one makes
        // Qt redraw this full-screen layer every vsync; this only repaints when the frame changes.
        Item {
          y: -pet.shownTop
          width: view.size
          height: view.size
          clip: true
          transform: Scale { origin.x: view.size / 2; xScale: pet.dir }

          Image {
            x: -pet.frame * view.size
            y: -pet.anim.row * view.size
            width: implicitWidth * view.px
            height: implicitHeight * view.px
            source: view.spriteUrl
            smooth: false
          }
        }
      }

      property int frame: 0
      onModeChanged: frame = 0
      Timer {
        interval: 1000 / pet.anim.fps
        running: store.shown && view.active
        repeat: true
        onTriggered: pet.frame = (pet.frame + 1) % pet.anim.frames
      }

      MouseArea {
        property real grabX: 0
        property real grabY: 0

        anchors.fill: parent
        cursorShape: Qt.PointingHandCursor
        onPressed: mouse => { grabX = mouse.x; grabY = mouse.y }
        onPositionChanged: mouse => {
          if (!view.brain) return
          if (view.brain.mode !== "held") {
            if (Math.abs(mouse.x - grabX) + Math.abs(mouse.y - grabY) < 6) return
            Brain.grab(view.brain)
          }
          view.brain.x = pet.x + mouse.x - grabX
          view.brain.y = pet.y + mouse.y - grabY
          view.sync()
        }
        onReleased: {
          if (!view.brain) return
          win.hurry()   // a sleeping pet ticks once a second; a fall or a pet has to show at once
          var w = view.brain.want
          if (view.brain.mode === "held") Brain.drop(view.brain)
          else Brain.pet(view.brain, win.boundsFor(view))
          if (w && !view.brain.want) root.lastServed[w] = Date.now()
          view.sync()
        }
        onDoubleClicked: {
          if (!view.brain) return
          win.hurry()
          Brain.spawnBall(view.brain, win.boundsFor(view))
          view.sync()
        }
      }
    }

    // Name tag, shown while she is being petted. Not in the input mask, so it never blocks clicks.
    Rectangle {
      visible: pet.mode === "petted" && view.name !== ""
      x: Math.round(pet.x + (view.size - width) / 2)
      y: pet.y - height - 4
      width: nameText.implicitWidth + 14
      height: nameText.implicitHeight + 6
      radius: 4
      color: "#e61e1e2e"
      border.color: "#966a3a"
      border.width: 1

      Text {
        id: nameText
        anchors.centerIn: parent
        text: view.name
        textFormat: Text.PlainText   // a pasted name must never be parsed as markup (e.g. <img> fetching a URL)
        color: "#fff6e8"
        font.pixelSize: 13
        font.bold: true
      }
    }

    // Speech bubble by her head while she asks for something; bounces once she has been ignored.
    // Not in the input mask: clicking her is how you serve it.
    Item {
      id: bubble
      property int bob: 0
      visible: pet.want !== "" && (pet.mode === "ask" || pet.mode === "walk")
      width: 16 * view.px
      height: 14 * view.px
      x: pet.dir > 0 ? pet.x + 21 * view.px : pet.x + view.size - 37 * view.px
      y: pet.y - (9 + bob) * view.px
      transform: Scale { origin.x: bubble.width / 2; xScale: pet.dir }

      Image {
        anchors.fill: parent
        source: view.spriteUrl
        sourceClipRect: Qt.rect((Brain.BUBBLES[pet.want] || 0) * 32, Brain.BUBBLE_ROW * 32, 16, 14)
        smooth: false
      }

      Timer {
        interval: 333
        running: bubble.visible && pet.nag
        repeat: true
        onTriggered: bubble.bob = 1 - bubble.bob
        onRunningChanged: if (!running) bubble.bob = 0
      }
    }

    Item {
      id: ball

      property bool shown: false
      property int frame: 0

      visible: shown
      // Zero size when hidden so it drops out of the input mask.
      width: shown ? view.ballSize : 0
      height: width

      Image {
        anchors.fill: parent
        source: view.spriteUrl
        sourceClipRect: Qt.rect(ball.frame * 32, Brain.YARN_ROW * 32, 12, 12)
        smooth: false
      }

      // Pick the ball up and throw it.
      MouseArea {
        property real grabX: 0
        property real grabY: 0
        property real vx: 0
        property real vy: 0
        property real lastT: 0

        anchors.fill: parent
        cursorShape: Qt.OpenHandCursor
        onPressed: mouse => {
          if (!view.brain || !view.brain.ball) return
          grabX = mouse.x; grabY = mouse.y
          vx = vy = 0
          lastT = Date.now()
          view.brain.ball.held = true
        }
        onPositionChanged: mouse => {
          var o = view.brain ? view.brain.ball : null
          if (!o || !o.held) return
          var now = Date.now(), dt = Math.max(1, now - lastT) / 1000
          var nx = ball.x + mouse.x - grabX, ny = ball.y + mouse.y - grabY
          vx = (nx - o.x) / dt; vy = (ny - o.y) / dt
          lastT = now
          o.x = nx; o.y = ny
          view.sync()
        }
        onReleased: {
          var o = view.brain ? view.brain.ball : null
          if (!o) return
          var fresh = Date.now() - lastT < 100   // a throw, not a let-go after holding still
          o.vx = fresh ? Math.max(-1500, Math.min(1500, vx)) : 0
          o.vy = fresh ? Math.max(-1500, Math.min(1500, vy)) : 0
          o.life = Brain.BALL_LIFE
          o.held = false
          win.hurry()
        }
      }
    }
  }
}
