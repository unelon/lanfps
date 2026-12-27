// The face as one upright picture: on every wall, and as the puzzle in the adverts.
import { photo } from './photo.js';
import { canvas, portrait } from './portrait.js';

export const SHAPE = 0.64; // width by height
let made = null;
export const card = () =>
  (made ||= (() => {
    const h = 1024,
      c = canvas(h, (x) => {
        const w = h * SHAPE;
        if (photo) {
          const k = photo.width / 970; // the numbers are pixels in the photo at that width
          x.drawImage(photo, 126 * k, 98 * k, 800 * k, 1250 * k, 0, 0, w, h);
        } else {
          x.fillStyle = '#e8d9bd';
          x.fillRect(0, 0, w, h);
          x.drawImage(portrait(), 0, (h - w * 1.1) / 2, w, w * 1.1);
        }
      }),
      o = document.createElement('canvas');
    o.width = h * SHAPE;
    o.height = h;
    o.getContext('2d').drawImage(c, 0, 0);
    return o;
  })());
