# Blackout Undead

A single-player, browser-based Call of Duty Zombies–style survival shooter with
**two playable view modes** — classic top-down, or a Wolfenstein-style
first-person raycaster — running on the exact same simulation.
Pure HTML5 Canvas + vanilla JavaScript — no dependencies, no build step, no asset
files (all sound effects are synthesized with the Web Audio API).

## Play

Open `index.html` in any modern browser, or serve the folder:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

Pick a mode on the title screen (or press `1` / `2`):

- **Top-down** — overhead twin-stick style view; aim with the mouse cursor.
- **First-person** — raycast FPS with pointer-lock mouse look, a weapon
  viewmodel, see-through window barricades, billboard sprites, floating door
  prices, and a minimap. Click to capture the mouse; Esc releases it (pauses).

Your last choice is remembered; Enter restarts in the same mode.
`index.html?mode=fps` / `?mode=topdown` skips the menu.

## Features

- **Round-based survival** with escalating zombie counts, health, and speed
  (walkers → joggers → sprinters), plus heavy **Brute** zombies on later rounds
- **Hellhound rounds** every ~5 rounds — fast dogs that materialize around you;
  clearing the round drops a Max Ammo
- **Points economy** — earn per hit, kill, headshot, knife kill, and barrier
  repair; spend on doors, weapons, ammo, perks, and the box
- **Six-room map** with purchasable doors, window barricades that zombies tear
  down and you rebuild, and a **power switch** that unlocks the late game
- **Mystery Box** (with weighted weapon pool, the teddy bear, and box
  relocation) and **Pack-a-Punch** weapon upgrades
- **5 perk machines**: Quick Revive (solo self-revive ×3), Juggernog,
  Speed Cola, Double Tap II, Stamin-Up
- **Power-up drops**: Max Ammo, Nuke, Insta-Kill, Double Points, Carpenter,
  Fire Sale
- **17 weapons** across pistols, shotguns, SMGs, rifles, LMGs, a sniper, the
  Ray Gun and the Thundergun — each with a Pack-a-Punched variant
  (e.g. M1911 → Mustang & Sally)
- Wall-buys, two weapon slots, knife melee, frag grenades (surviving zombies
  become crawlers), headshots, bullet penetration on the sniper
- Sprint with stamina, aim-down-sights, dynamic crosshair spread, recoil heat,
  hit markers, screen shake, blood decals, tracers, muzzle flash, and a
  light/fog system that changes when the power comes on
- Best-round high score saved to `localStorage`

## Controls

| Key | Action |
| --- | --- |
| WASD | Move (view-relative in FPS mode) |
| Mouse | Aim / shoot (mouse look in FPS mode) |
| Right click | Aim down sights |
| Shift | Sprint |
| R | Reload |
| F | Interact (buy / open / repair) |
| Q / 1 / 2 / wheel | Switch weapon |
| V | Knife |
| G | Grenade |
| Esc / P | Pause |
| M | Mute |

## Tips

- Knife everything in round 1 (130 points a kill) and let zombies hit barriers
  you rebuild for extra points.
- Buy Juggernog the moment the power is on — it's the difference between two
  hits and five.
- Keep a crawler alive at the end of a round to shop in peace.
- Train zombies in circles around the pillars instead of camping once rounds
  get fast.
