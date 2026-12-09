# Buffcraft

A small voxel sandbox for the browser. Mine blocks, build a base, and brew buffs.

## Play

```bash
npm start
```

Open <http://127.0.0.1:5173>.

## Controls

| Input | Action |
| --- | --- |
| W A S D | Move |
| Space | Jump / swim up |
| Shift | Sprint |
| Mouse | Look |
| Left click | Mine block (hold to keep mining) |
| Right click | Place selected block |
| 1 – 9, mouse wheel | Select hotbar block |
| E | Open or close crafting |

## Crafting

Mine **Buff Crystal** (the purple ore underground) to brew buffs:

- **Speed** — +45% walk speed, 25 seconds
- **Jump** — +35% jump height, 25 seconds
- **Power** — mine 3×3 blocks at double speed, 25 seconds

Planks and glass have their own recipes in the crafting panel.

## Saving

The world saves to the browser's local storage automatically every 20 seconds, when you open the crafting panel, and when you leave the page. The start screen shows **Continue saved world** when a save exists.

## Notes

- The world is 112 × 112 blocks wide and 64 blocks tall, generated from noise with trees and ore.
- Terrain is drawn with merged chunk meshes (16 × 16 chunks) for speed.
- Three.js loads from a CDN, so the first load needs a network connection.
