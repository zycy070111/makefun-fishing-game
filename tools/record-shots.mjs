// Records the game's own render() draw calls for each ?shot= preset
// state, so tools/rasterize-shots.py can rasterize them into
// screenshots/ without a browser. In a browser the identical states
// are at game/index.html?shot=fight|cast|catch|shop.
//
// render.js only uses a small, fixed slice of the canvas 2D API
// (paths, arcs, ellipses, rects, text). This tool hands it a recording
// stub instead of a real context: every path is flattened to a
// polyline (curves and arcs are sampled), and each fill/stroke/text
// becomes one JSON command with the style that was current at the time.

import { writeFileSync } from 'node:fs';
import { render } from '../game/src/render.js';
import { PRESETS } from '../game/src/presets.js';

function createRecorder() {
  const commands = [];
  let subpaths = [];
  let currentPoint = null;

  const ctx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '16px Georgia, serif',
    textAlign: 'left',
    textBaseline: 'middle',
    globalAlpha: 1,
    lineCap: 'butt',

    beginPath() { subpaths = []; currentPoint = null; },
    moveTo(x, y) { currentPoint = [x, y]; subpaths.push([currentPoint]); },
    lineTo(x, y) {
      if (!currentPoint) return ctx.moveTo(x, y);
      currentPoint = [x, y];
      subpaths[subpaths.length - 1].push(currentPoint);
    },
    quadraticCurveTo(cx, cy, x, y) {
      const [sx, sy] = currentPoint;
      const STEPS = 16;
      for (let i = 1; i <= STEPS; i++) {
        const t = i / STEPS; const u = 1 - t;
        ctx.lineTo(u * u * sx + 2 * u * t * cx + t * t * x, u * u * sy + 2 * u * t * cy + t * t * y);
      }
    },
    arc(x, y, r, startAngle, endAngle) {
      sampleArc((a) => [x + r * Math.cos(a), y + r * Math.sin(a)], startAngle, endAngle, 0.2);
    },
    ellipse(x, y, rx, ry, rotation, startAngle, endAngle) {
      const cosRot = Math.cos(rotation); const sinRot = Math.sin(rotation);
      sampleArc((a) => [
        x + rx * Math.cos(a) * cosRot - ry * Math.sin(a) * sinRot,
        y + rx * Math.cos(a) * sinRot + ry * Math.sin(a) * cosRot,
      ], startAngle, endAngle, null);
    },
    closePath() {
      const last = subpaths[subpaths.length - 1];
      if (last && last.length) last.push(last[0]);
    },
    fill() {
      commands.push({ op: 'fill', path: subpaths, color: ctx.fillStyle, alpha: ctx.globalAlpha });
    },
    stroke() {
      commands.push({ op: 'stroke', path: subpaths, color: ctx.strokeStyle, width: ctx.lineWidth, alpha: ctx.globalAlpha });
    },
    fillRect(x, y, w, h) {
      commands.push({ op: 'fill', path: [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]], color: ctx.fillStyle, alpha: ctx.globalAlpha });
    },
    strokeRect(x, y, w, h) {
      commands.push({ op: 'stroke', path: [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]], color: ctx.strokeStyle, width: ctx.lineWidth, alpha: ctx.globalAlpha });
    },
    fillText(s, x, y) {
      commands.push({ op: 'text', s: String(s), x, y, font: ctx.font, color: ctx.fillStyle, align: ctx.textAlign, alpha: ctx.globalAlpha });
    },
    measureText(s) {
      const size = parseFloat(ctx.font.match(/([\d.]+)px/)[1]);
      return { width: String(s).length * size * 0.58 };
    },
  };

  function sampleArc(pointAt, startAngle, endAngle, stepRadians) {
    let end = endAngle;
    while (end < startAngle) end += Math.PI * 2;
    if (end - startAngle > Math.PI * 2) end = startAngle + Math.PI * 2;
    const steps = stepRadians ? Math.max(8, Math.ceil((end - startAngle) / stepRadians)) : 40;
    for (let i = 0; i <= steps; i++) {
      const angle = startAngle + (end - startAngle) * i / steps;
      const [px, py] = pointAt(angle);
      if (i === 0 && !currentPoint) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  }

  return { ctx, commands };
}

const SHOTS = [
  ['1-fight', 'fight'],
  ['2-cast', 'cast'],
  ['3-catch', 'catch'],
  ['4-shop', 'shop'],
];

for (const [file, name] of SHOTS) {
  const { ctx, commands } = createRecorder();
  render(ctx, PRESETS[name](), {});
  writeFileSync(new URL('./' + file + '.json', import.meta.url), JSON.stringify(commands));
  console.log(file, commands.length, 'draw commands');
}
