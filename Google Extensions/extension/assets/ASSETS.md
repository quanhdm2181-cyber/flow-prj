# Image assets

| File | What | Source |
|---|---|---|
| `trees/oak.webp` | Meadow Oak picture in the "Garden collection" list | Flow case study Figma file (https://stew-tweet-27620747.figma.site/), image node "oak", asset `df367c33d6a5ecde064f1704c46672e1b07d25e2.png` |
| `trees/pine.webp` | Morning Pine picture in the "Garden collection" list | Same case study, image node "spruce", asset `983153a5cbe90a0bc1e66db9c4dfe80358c441e6.png` |

- **Source:** images from the Flow case study Figma file (the case study page credits Flow as a collaboration between kwan & Lou). The other four trees in the list are the app's own drawings, unchanged.
- **Use:** bundled for QFlou with the credit above.
- Downloaded once at build time (26 Nov 2026) from the case study's published assets (`/_assets/v11/<asset>.png`, 1000 × 1000 PNG). Nothing is fetched at runtime; the extension makes no network requests.
- Optimised for the list: cropped to the tree, scaled to 192 × 192 px, saved as WebP (quality 82).
- The case study has no pictures for Cherry Blossom, Silver Birch, Lilac Jacaranda or Lemon Tree, so those keep the extension's own drawn art (js/trees.js).
- All other artwork (trees in the garden, the island, icons) is original to this project, as before. Fonts: see fonts/OFL.txt.
