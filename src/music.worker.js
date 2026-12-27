// Plays the notes into a long list of samples, away from the game so nothing stutters
import { compose } from './music.js';
const d = compose();
postMessage(d, [d.buffer]);
