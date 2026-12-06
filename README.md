# G0109: Color Cannon

A zero-dependency HTML5 canvas arcade game. Match each target's color and shape, protect the core, build a combo, and survive increasingly difficult waves.

## Run

Open `index.html` in a modern browser. No build step or package installation is required.

## Controls

- Aim: mouse or touch
- Fire: left mouse button or tap
- Swap the current and queued colors: Space, right-click, or keys `1`–`4`
- Prism Overdrive: `E` or `Shift` when the meter is full
- Pause/resume: `P` or `Escape`
- Mute/unmute: `M`
- Start: click **Start Game** or press `Enter`
- Play again: click **Play Again**, press `Space`, or press `Enter`
- On touch screens, tap the cannon base to swap colors

## Game rules

The four colors use distinct shapes for colorblind accessibility. Matching a target earns points and charges Prism Overdrive. A wrong-color hit resets the combo and knocks the target upward. Shielded targets require a matching shield-color hit before their core can be damaged; splitter bombs repaint nearby targets when hit. Targets reaching the red danger line cost one Core Integrity point.

Every 15 destroyed targets advances the wave. Chameleons, shielded targets, and splitter bombs are introduced in waves 2, 4, and 6. The best score and wave are saved in browser `localStorage`.

## Project files

- `index.html` — page structure and canvas
- `style.css` — responsive 4:3 presentation
- `script.js` — game loop, rendering, input, combat, audio, and persistence
