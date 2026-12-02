import QtQuick
import Quickshell
import qs.Commons
import qs.Ui
import "Brain.js" as Brain

// Bar button + settings panel. Settings live on the pet service (Service.qml),
// which saves them; this file only reads and writes them.
Panel {
  id: root
  moduleName: "skrilexxx.pixel-pets"

  // Per species: the settings that hold its name and coat, its coats (sheets in sprites/) and toy.
  readonly property var species: ({
    cat: {
      label: "Cat", nameKey: "name", coatKey: "coat", sizeKey: "size", toy: "Give yarn ball", her: "her",
      coats: [
        { value: "orange", label: "Orange" },
        { value: "grey", label: "Grey" },
        { value: "black", label: "Tuxedo" },
        { value: "white", label: "White" },
        { value: "cream", label: "Cream" }
      ]
    },
    dog: {
      label: "Dog", nameKey: "dogName", coatKey: "dogCoat", sizeKey: "dogSize", toy: "Throw tennis ball", her: "him",
      coats: [
        { value: "golden", label: "Golden" },
        { value: "shiba", label: "Shiba" },
        { value: "husky", label: "Husky" },
        { value: "dalmatian", label: "Dalmatian" },
        { value: "chocolate", label: "Choco" }
      ]
    }
  })
  // The pet the Look settings apply to: the one that is out, or with both out the one picked under EDIT.
  property string editing: "cat"
  readonly property string kindKey: !store ? "cat" : store.species === "both" ? editing : store.species === "dog" ? "dog" : "cat"
  readonly property var kind: species[kindKey]

  // The service is created independently of the bar, so look it up when needed.
  property var pet: null
  function findPet() {
    var shell = root.bar ? root.bar.shell : null
    pet = shell && typeof shell.serviceFor === "function" ? shell.serviceFor(root.moduleName) : null
  }
  readonly property var store: pet ? pet.settings : null
  property string tab: "look"   // which settings page the panel shows
  function set(key, value) { if (store) store[key] = value }
  // Saves a name still being typed before the field switches to the other pet.
  function keepName() { if (nameField.activeFocus) set(kind.nameKey, nameField.text.trim()) }

  onOpenedChanged: if (opened) findPet()
  Component.onCompleted: findPet()
  // The bar icon follows the pet, so keep looking until the service is up (it may start after the bar).
  Timer {
    interval: 1000
    repeat: true
    running: !root.pet
    onTriggered: root.findPet()
  }

  implicitWidth: button.implicitWidth
  implicitHeight: button.implicitHeight

  BarIconButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    // nf-md-dog, nf-md-paw for both, nf-md-cat
    text: String.fromCodePoint(({ dog: 0xF0A43, both: 0xF03E9 })[root.store ? root.store.species : ""] || 0xF011B)
    tooltipText: ""
    dimmed: root.store ? !root.store.shown : false
    onPressed: function(b) {
      if (b === Qt.RightButton) {
        root.findPet()
        root.set("shown", !(root.store && root.store.shown))
      } else root.toggle()
    }
  }

  KeyboardPanel {
    id: panel
    anchorItem: button
    owner: root
    bar: root.bar
    open: root.opened
    focusTarget: keyCatcher
    contentWidth: panel.fittedContentWidth(Style.space(380))
    contentHeight: panel.fittedContentHeight(column.implicitHeight)

    PanelKeyCatcher {
      id: keyCatcher
      anchors.fill: parent
      onCloseRequested: root.close()
      onTabRequested: function(direction) { root.switchPanel(direction) }

      Column {
        id: column
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.top: parent.top
        spacing: Style.space(14)

        Text {
          visible: !root.store
          width: parent.width
          wrapMode: Text.WordWrap
          text: "The pet isn't running. Enable it with: omarchy plugin enable skrilexxx.pixel-pets"
          color: root.bar.foreground
          font.family: root.bar.fontFamily
          font.pixelSize: Style.font.body
        }

        // ---------- Hero: live preview · name ----------
        Item {
          visible: !!root.store
          width: parent.width
          implicitHeight: preview.height

          AnimatedSprite {
            id: preview
            width: 64
            height: 64
            anchors.left: parent.left
            anchors.verticalCenter: parent.verticalCenter
            source: root.pet ? root.pet.spriteUrlOf(root.kindKey) : ""
            frameWidth: 32
            frameHeight: 32
            frameY: Brain.ANIMS.idle.row * 32
            frameCount: Brain.ANIMS.idle.frames
            frameRate: Brain.ANIMS.idle.fps
            running: root.opened
            interpolate: false
            smooth: false
          }

          Column {
            anchors.left: preview.right
            anchors.leftMargin: Style.space(14)
            anchors.right: parent.right
            anchors.verticalCenter: parent.verticalCenter
            spacing: Style.space(4)

            PanelSectionHeader {
              text: "NAME"
              foreground: root.bar.foreground
              fontFamily: root.bar.fontFamily
            }

            TextField {
              id: nameField
              width: parent.width
              text: root.store ? root.store[root.kind.nameKey] : ""
              maximumLength: 24
              placeholderText: "Give " + root.kind.her + " a name"
              foreground: root.bar.foreground
              font.family: root.bar.fontFamily
              onEditingFinished: root.set(root.kind.nameKey, text.trim())
            }
          }
        }

        ButtonGroup {
          visible: !!root.store
          width: parent.width
          options: [
            { value: "look", label: "Look" },
            { value: "behaviour", label: "Behaviour" },
            { value: "care", label: "Care" }
          ]
          value: root.tab
          foreground: root.bar.foreground
          fontFamily: root.bar.fontFamily
          onChanged: function(v) { root.tab = v }
        }

        PanelSeparator { visible: !!root.store; foreground: root.bar.foreground }

        Section {
          title: "PET"
          tab: "look"
          ButtonGroup {
            width: parent.width
            options: [{ value: "cat", label: "Cat" }, { value: "dog", label: "Dog" }, { value: "both", label: "Both" }]
            value: root.store ? root.store.species : "cat"
            foreground: root.bar.foreground
            fontFamily: root.bar.fontFamily
            fontSize: Style.font.bodySmall
            onChanged: function(v) { root.keepName(); root.set("species", v) }
          }
        }

        Section {
          title: "EDIT"
          tab: "look"
          visible: !!root.store && root.tab === "look" && root.store.species === "both"
          ButtonGroup {
            width: parent.width
            options: [{ value: "cat", label: "Cat" }, { value: "dog", label: "Dog" }]
            value: root.editing
            foreground: root.bar.foreground
            fontFamily: root.bar.fontFamily
            fontSize: Style.font.bodySmall
            onChanged: function(v) { root.keepName(); root.editing = v }
          }
        }

        Section {
          title: "COAT"
          tab: "look"
          ButtonGroup {
            width: parent.width
            options: root.kind.coats
            value: root.store ? root.store[root.kind.coatKey] : ""
            foreground: root.bar.foreground
            fontFamily: root.bar.fontFamily
            fontSize: Style.font.bodySmall
            onChanged: function(v) { root.set(root.kind.coatKey, v) }
          }
        }

        Section {
          title: "SIZE"
          tab: "look"
          ButtonGroup {
            width: parent.width
            options: [
              { value: "small", label: "Small" },
              { value: "medium", label: "Medium" },
              { value: "large", label: "Large" }
            ]
            value: root.store ? root.store[root.kind.sizeKey] : ""
            foreground: root.bar.foreground
            fontFamily: root.bar.fontFamily
            fontSize: Style.font.bodySmall
            onChanged: function(v) { root.set(root.kind.sizeKey, v) }
          }
        }

        Section {
          title: "MONITOR"
          tab: "look"
          ButtonGroup {
            width: parent.width
            // "Auto" lets the compositor pick; otherwise pin her to one output.
            options: [{ value: "", label: "Auto", tooltip: "Let Hyprland pick the screen" }].concat(
              Quickshell.screens.map(s => ({
                value: s.name,
                label: s.name + (s.height > s.width ? " · V" : " · H"),
                tooltip: (s.model || s.name) + (s.height > s.width ? " (vertical)" : " (horizontal)")
              })))
            value: root.store ? root.store.monitor : ""
            foreground: root.bar.foreground
            fontFamily: root.bar.fontFamily
            fontSize: Style.font.bodySmall
            onChanged: function(v) { root.set("monitor", v) }
          }
        }

        Section {
          title: "ENERGY"
          tab: "behaviour"
          PanelSlider {
            width: parent.width
            bar: root.bar
            value: root.store ? root.store.energy : 0.5
            minimum: 0
            maximum: 1
            step: 0.1
            onReleased: function(v) { root.set("energy", v) }
          }
          Item {
            width: parent.width
            implicitHeight: lazyLabel.implicitHeight
            Text {
              id: lazyLabel
              text: "Lazy"
              color: Qt.darker(root.bar.foreground, 1.4)
              font.family: root.bar.fontFamily
              font.pixelSize: Style.font.caption
            }
            Text {
              anchors.right: parent.right
              text: "Playful"
              color: Qt.darker(root.bar.foreground, 1.4)
              font.family: root.bar.fontFamily
              font.pixelSize: Style.font.caption
            }
          }
        }

        Section {
          title: "NAP SPOT"
          tab: "behaviour"
          ButtonGroup {
            width: parent.width
            options: [
              { value: "", label: "Anywhere" },
              { value: "left", label: "Left" },
              { value: "right", label: "Right" }
            ]
            value: root.store ? root.store.napSpot : ""
            foreground: root.bar.foreground
            fontFamily: root.bar.fontFamily
            fontSize: Style.font.bodySmall
            onChanged: function(v) { root.set("napSpot", v) }
          }
        }

        Section {
          title: "NAP LENGTH"
          tab: "behaviour"
          ButtonGroup {
            width: parent.width
            options: [
              { value: "0", label: "Short", tooltip: "Random length, based on energy" },
              { value: "5", label: "5 min" },
              { value: "15", label: "15 min" },
              { value: "30", label: "30 min" },
              { value: "60", label: "1 h" }
            ]
            value: root.store ? String(root.store.napMinutes) : "0"
            foreground: root.bar.foreground
            fontFamily: root.bar.fontFamily
            fontSize: Style.font.bodySmall
            onChanged: function(v) { root.set("napMinutes", Number(v)) }
          }
        }

        Column {
          visible: !!root.store
          width: parent.width
          spacing: Style.space(6)

          Toggle {
            visible: root.tab === "look"
            width: parent.width
            label: "Show pet"
            description: "Right-click the bar icon to toggle quickly"
            checked: root.store ? root.store.shown : false
            foreground: root.bar.foreground
            fontFamily: root.bar.fontFamily
            onClicked: root.set("shown", !checked)
          }
          Toggle {
            visible: root.tab === "behaviour"
            width: parent.width
            label: "Follow time of day"
            description: root.store && root.store.dayCycle && root.pet ? Brain.dayPhase(root.pet.hour)
              : "Lively mornings, sleepy evenings and nights"
            checked: root.store ? root.store.dayCycle : false
            foreground: root.bar.foreground
            fontFamily: root.bar.fontFamily
            onClicked: root.set("dayCycle", !checked)
          }
          Toggle {
            visible: root.tab === "behaviour"
            width: parent.width
            label: "Chase the mouse"
            checked: root.store ? root.store.chaseMouse : false
            foreground: root.bar.foreground
            fontFamily: root.bar.fontFamily
            onClicked: root.set("chaseMouse", !checked)
          }
          Toggle {
            visible: root.tab === "behaviour"
            width: parent.width
            label: "Peek over windows"
            checked: root.store ? root.store.hangOnWindows : false
            foreground: root.bar.foreground
            fontFamily: root.bar.fontFamily
            onClicked: root.set("hangOnWindows", !checked)
          }
          Toggle {
            visible: root.tab === "behaviour"
            width: parent.width
            label: "Wander off"
            description: "Now and then they leave the screen for a while. A toy or a reminder calls them back"
            checked: root.store ? root.store.wander : false
            foreground: root.bar.foreground
            fontFamily: root.bar.fontFamily
            onClicked: root.set("wander", !checked)
          }
          Toggle {
            visible: root.tab === "care"
            width: parent.width
            label: "Care reminders"
            description: "They ask for water, food and breaks: click the pet to give it"
            checked: root.store ? root.store.reminders : false
            foreground: root.bar.foreground
            fontFamily: root.bar.fontFamily
            onClicked: root.set("reminders", !checked)
          }
        }

        Interval { title: "WATER"; key: "waterMinutes"; choices: [30, 45, 60] }
        Interval { title: "FOOD"; key: "foodMinutes"; choices: [180, 240, 300] }
        Interval { title: "BREAK"; key: "breakMinutes"; choices: [45, 60, 90] }

        PanelSeparator { visible: !!root.store; foreground: root.bar.foreground }

        Button {
          visible: !!root.store
          width: parent.width
          iconText: String.fromCodePoint(0xF03E9)   // nf-md-paw
          text: root.kind.toy
          bordered: true
          enabled: root.store ? root.store.shown : false
          foreground: root.bar.foreground
          fontFamily: root.bar.fontFamily
          onClicked: if (root.pet) root.pet.giveBall(root.kindKey)
        }
      }
    }
  }

  // How often a reminder comes, in minutes; shown while reminders are on.
  component Interval: Section {
    property string key: ""
    property var choices: []
    visible: !!root.store && root.store.reminders && root.tab === "care"
    ButtonGroup {
      width: parent.width
      options: parent.choices.map(m => ({ value: String(m), label: m % 60 ? m + " min" : m / 60 + " h" }))
      value: root.store ? String(root.store[parent.key]) : ""
      foreground: root.bar.foreground
      fontFamily: root.bar.fontFamily
      fontSize: Style.font.bodySmall
      onChanged: function(v) { root.set(parent.key, Number(v)) }
    }
  }

  component Section: Column {
    property string title: ""
    property string tab: ""
    visible: !!root.store && root.tab === tab
    width: parent.width
    spacing: Style.space(8)

    PanelSectionHeader {
      text: parent.title
      foreground: root.bar.foreground
      fontFamily: root.bar.fontFamily
    }
  }
}
