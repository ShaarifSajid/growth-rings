// A picture of the tree to keep or post. Made in the browser, and it never shows the Hevy username.
import { treeSVG } from './tree.js';
import { VISITORS } from './life.js';

const STYLE = '<style>.ln{fill:none;stroke:#3a1d0e;stroke-width:5;stroke-linecap:round;stroke-linejoin:round}</style>';
function picture(svg) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), im = new Image();
    im.onload = () => { ok(im); URL.revokeObjectURL(url); }; im.onerror = () => { no(new Error('The picture could not be drawn')); URL.revokeObjectURL(url); };
    im.src = url;
  });
}
export async function treeCard(s, { name, when, font, example }) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1080; c.height = 1350;
  const im = await picture(treeSVG(s, { labels: false }).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="1520" height="1280" ').replace('>', '>' + STYLE));
  g.fillStyle = '#bfe8f7'; g.fillRect(0, 0, 1080, 1350);
  g.textAlign = 'center'; g.fillStyle = '#1d2b1f';
  let z = 92; do g.font = font(z, 800); while (g.measureText(name).width > 960 && --z > 30);
  g.fillText(name, 540, 128);
  g.font = font(38, 600); g.fillStyle = '#4c5f4e'; g.fillText(`${s.stage.name}, ${when}`, 540, 188);
  g.save(); g.beginPath(); g.roundRect(50, 232, 980, 825, 44); g.clip(); g.drawImage(im, 50, 232, 980, 825); g.restore();
  const facts = [s.streak ? [s.streak, 'week streak'] : [s.best, 'best week streak'], [s.sets.toLocaleString(), s.sets === 1 ? 'set' : 'sets'], [`${VISITORS.filter(v => v.got(s)).length}/${VISITORS.length}`, 'visitors']];
  facts.forEach(([n, label], i) => { const x = 213 + i * 327; g.fillStyle = i ? '#1d2b1f' : '#c9500b'; g.font = font(72, 800); g.fillText(n, x, 1160); g.fillStyle = '#4c5f4e'; g.font = font(32, 600); g.fillText(label, x, 1206); });
  g.font = font(30, 600); g.fillText(`${example ? 'A made-up example' : 'Grown from a Hevy log'} by Growth Rings. ${location.host}`, 540, 1300);
  return c;
}
