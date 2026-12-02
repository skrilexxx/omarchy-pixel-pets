# Pixel Pets

![Pixel Pets](preview.png)

A pixel-art cat, a dog, or both, living on your [Omarchy](https://omarchy.org) desktop. They walk along the
bottom of the screen, sit, nap, and stay out of your way: clicks next to them go straight through to your windows.

- **Click** a pet to pet it.
- **Drag** a pet to pick it up, let go to drop it.
- **Double-click** a pet for its toy. Pick the toy up and they watch it in your hand; throw it and they go for it.
- Wiggle the **mouse** near the bottom of the screen and they may stalk and pounce on it.

They hide under fullscreen apps.

## The cat

She chases her ball of yarn and bats it around. Now and then she climbs up one of your windows (back to you,
tail swinging), slips over its top edge and peeks back over it, then climbs back down. Click her while she peeks
and she ducks; if the window closes or moves, she drops.

Between all that she grooms, yawns, and stretches after naps.

## The dog

Pick the dog instead of (or as well as) the cat: golden, shiba, husky, dalmatian or chocolate lab. He stays on the
ground, sniffs along the floor, barks and chases his tail. Double-click him to throw a tennis ball: he fetches it
back to where it was thrown from, then bows and barks for another throw. Throw it yourself and he brings it
back to where you let go.

## Both together

With both out they visit each other: they sit side by side, play (the dog bows and gets a paw on the nose),
yawn after one another and nap face to face. A lively dog sometimes chases the cat up a window or off the
screen. Each keeps its own name, coat and size. Care reminders take turns between them.

**Wander off** (off by default) lets them leave the screen now and then and walk back in a few minutes later:
the cat is away about half the time, the dog about a fifth. A toy or a due reminder calls them back.

## Care reminders

They can remind you to look after yourself. Every so often a pet sits down with a speech bubble asking for
**water**, **food** or a **break** (its toy). Click it to give it: it drinks or eats from a bowl, or the toy
drops out for a play break. Ignore it for five minutes and it comes over to your mouse with the bubble
bouncing. With both out they take turns. Timers start over when you come back after being away (idle, locked or asleep) for five
minutes or more.

## Settings

Click the bar icon (a cat, a dog, or a paw for both) to open the settings, in three tabs:

- **Look**: cat, dog or both; each pet's name, coat and size; which monitor they live on.
- **Behaviour**: energy (lazy to playful), where and how long they nap, whether they follow the time of day
  (lively mornings, sleepy evenings and nights), chase the mouse, climb windows (the cat) or wander off.
- **Care**: care reminders and how often they come (water 30-60 min, food 3-5 h, break 45-90 min).

A button gives the yarn ball or throws the tennis ball. Right-click the icon to hide or show them. A pet's name
pops up when you pet it.

Settings are saved in `~/.config/omarchy/pixel-pets.json`.

## Install

```sh
omarchy plugin add https://github.com/skrilexxx/omarchy-pixel-pets --enable
```

Remove with `omarchy plugin remove skrilexxx.pixel-pets`.

## Requirements

Omarchy with its Quickshell-based shell (Hyprland). No other dependencies: the pet is plain QML and PNG
sprites, and reads window and mouse positions from Hyprland's own IPC socket. She saves her settings to
`~/.config/omarchy/pixel-pets.json` and doesn't touch any other config.

## Develop

```sh
python3 tools/make_sprites.py   # redraw sprites/<species>-<coat>.png (coats are in SPECIES)
python3 tools/make_preview.py . preview.png   # rebuild the store preview from the sprites
node tools/test_brain.js        # behaviour self-check
omarchy plugin validate .

# install the working copy (plugin folders may not be symlinks)
rsync -a --delete --exclude .git ./ ~/.config/omarchy/plugins/skrilexxx.pixel-pets/
omarchy-shell shell rescanPlugins
omarchy plugin enable skrilexxx.pixel-pets   # puts the icon in the right of the bar
omarchy restart shell           # needed after changing .qml/.js; images hot-reload, code does not
```

Layout: `Service.qml` is the pet window, input and saved settings, `Panel.qml` is the bar icon and settings
panel, `Brain.js` is the behaviour, `tools/make_sprites.py` draws the
sprite sheet (32x32 frames, one row per animation).

## Credits

The dog, both pets together and wandering off are by [dellMarco](https://github.com/dellMarco). The monitor
setting and the nap spot and length are by [vitorcanoas](https://github.com/vitorcanoas).

## License

MIT, code and art.
