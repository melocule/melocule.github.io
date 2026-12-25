// The brush case. Sizes are inches on paper. Each brush remembers its own size and strength.
export const BASE = {
  tip: '', hard: .92, round: 1, angle: 0, follow: false, azimuth: false, spacing: .07, flow: 1, opacity: 1, accum: 'max', blend: 'normal',
  pSize: 0, pFlow: 0, minSize: .15, pCurve: 1, scatter: 0, count: 1, dot: 1, jSize: 0, jAngle: 0, jFlow: 0, tooth: 0, toothScale: .9, toothFine: .5, wet: 0, gran: 0, paper: .55, toneAmt: 0, stream: .3, tiltSize: 0, tiltFade: 0,
};
const B = (id, group, size, max, o) => ({ ...BASE, id, group, size, max, ...o });
export const PRESETS = [
  // pencils and pens
  B('pencil', 'line', .03, .3, { hard: .7, spacing: .12, pSize: .35, pFlow: .85, minSize: .5, tooth: .85, toothFine: .8, toothScale: 1.1, stream: .25, tiltSize: 5, tiltFade: .55, jAngle: 1 }),
  B('graphite', 'line', .11, .6, { tip: 'chalk', spacing: .1, pFlow: .9, pSize: .15, minSize: .6, tooth: .95, toothFine: .45, toothScale: .8, stream: .2, tiltSize: 2, tiltFade: .4, jAngle: 1 }),
  B('liner', 'line', .022, .2, { hard: 1, spacing: .1, pSize: .35, minSize: .45, stream: .5 }),
  B('ink', 'line', .07, .5, { hard: 1, spacing: .05, pSize: 1, minSize: .04, pCurve: 1.25, stream: .62 }),
  // markers
  B('felt', 'marker', .075, .4, { hard: .94, spacing: .06, pSize: .18, minSize: .7, blend: 'multiply', opacity: .86, gran: .08, paper: .9, stream: .4 }),
  B('chisel', 'marker', .2, .9, { tip: 'flat', hard: .95, round: .32, angle: 42, spacing: .05, blend: 'multiply', opacity: .8, gran: .1, paper: .9, stream: .35 }),
  // watercolour
  B('water', 'wet', .26, 1.3, { hard: .15, spacing: .07, pSize: .75, pFlow: .8, minSize: .2, blend: 'multiply', opacity: .82, wet: .95, gran: .55, stream: .45 }),
  B('wash', 'wet', .7, 2.6, { hard: .02, spacing: .07, pSize: .3, pFlow: .8, minSize: .5, blend: 'multiply', opacity: .6, wet: .6, gran: .8, paper: .42, stream: .4 }),
  // paint
  B('gouache', 'paint', .2, 1.2, { tip: 'bristle', follow: true, spacing: .018, pSize: .4, minSize: .5, flow: 1, toneAmt: .07, stream: .35 }),
  B('dry', 'paint', .32, 1.6, { tip: 'dry', follow: true, spacing: .012, pFlow: .45, pSize: .2, minSize: .7, tooth: .45, toothFine: .2, toneAmt: .12, stream: .3 }),
  // soft and dusty
  B('air', 'soft', .6, 3, { hard: 0, spacing: .08, accum: 'over', flow: .3, pFlow: .9, stream: .25 }),
  B('crayon', 'soft', .1, .6, { tip: 'chalk', spacing: .09, pFlow: .6, pSize: .15, minSize: .7, tooth: 1, toothFine: .1, toothScale: .55, jAngle: 1, stream: .2 }),
  B('spray', 'soft', .55, 2.4, { tip: 'spray', spacing: .1, accum: 'over', flow: .94, pFlow: .45, jAngle: 1, jSize: .3, stream: .1 }),
  // marks
  B('freckle', 'mark', .3, 1.4, { hard: 1, dot: .17, spacing: .17, count: 1, scatter: .46, jSize: .6, pSize: .5, minSize: .4, stream: .1 }),
  B('splat', 'mark', .4, 1.6, { tip: 'splat', spacing: .8, jAngle: 1, jSize: .6, scatter: .25, pSize: .5, minSize: .4, stream: .1 }),
  B('petal', 'mark', .16, .9, { tip: 'petal', follow: true, spacing: .95, jSize: .25, jAngle: .06, pSize: .6, minSize: .4, stream: .5 }),
];
export const GROUPS = ['line', 'marker', 'wet', 'paint', 'soft', 'mark', 'mine'];
export const SMUDGE = { ...BASE, id: 'smudge', group: 'line', size: .16, max: 1, hard: .2 };
export const ERASERS = ['liner', 'air', 'crayon'];
