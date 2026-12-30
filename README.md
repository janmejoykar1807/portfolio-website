# Janmejoy Kar - Portfolio Website

Live site: https://janmejoykar-portfolio.vercel.app/

The page opens on a desk seen from above. Scrolling zooms into the picture on the paper, then a car drives through a city from sunrise to night. Each clock-ring gate is a portal into the next time of day, and each stop shows part of the resume, oldest first. After the night stop the view returns to the desk.

"Read as a page" shows everything as plain text with full details. It is the default for visitors who have reduced motion turned on, and the fallback when 3D graphics are not available.

## Files

Everything the site serves is in `public/`. There is no build step.

| File | What it holds |
| --- | --- |
| `index.html` | All text. Each `<section class="stop">` is one stop; `data-d` is its position on the road |
| `style.css` | Panels, navigation and page view |
| `main.js` | Scrolling, camera, times of day, portals |
| `world.js` | Road, city, road signs, project screens, gates |
| `desk.js` | Opening and closing desk scene |
| `car.js`, `textures.js` | The car and the drawn surface textures |
| `assets/` | Car model, desk photographs, link preview image |
| `vendor/` | three.js r180 (MIT) |

When you change a job, project or certification, update the text in `index.html` and the matching sign in `world.js`. The short job list on the desk paper is in `desk.js`.

## Run it locally

```bash
npm start
```

## Deployment

Vercel serves `public/` as it is (see `vercel.json`). Merging into `master` updates the live site.

## Credits

- Car: [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), modified. The license requires the credit line at the end of the site, so please keep it.
- 3D: [three.js](https://threejs.org), MIT license. `vendor/GLTFLoader.js` has a small local change, marked in the file.
- Desk photographs: generated with Canva.
