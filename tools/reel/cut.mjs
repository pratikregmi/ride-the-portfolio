/**
 * The edit: which shot plays when, in frames at 30 a second. 120 beats a
 * minute, so a beat is 15 frames and every cut lands on one.
 * Read by build.mjs (pictures), titles.html (words) and music.py (sound).
 */
export const CUT = [
  { shot: 'hook', frames: 60 },
  { shot: 'city', frames: 60 },
  { shot: 'side', frames: 60, from: 12 },
  { shot: 'stop', frames: 60 },
  { shot: 'hero', frames: 60 },
  { shot: 'run', frames: 180 },
  { shot: 'short', frames: 60 }, // drawn by titles.html
  { shot: 'me', frames: 90, from: 4 },
  { shot: 'skills', frames: 60 },
  { shot: 'game', frames: 60, from: 14 },
  { shot: 'end', frames: 150 },
]
export const TOTAL = CUT.reduce((n, c) => n + c.frames, 0)
