// Auto-tour script with virtual operator cursor.
// Loops smoothly when idle; any user pointer/wheel/key input immediately hands control over.
// 25 s of quiet can hand control back, or visitor clicks the top tour chip anytime.

export const TOUR_DURATION = 46; // seconds per full loop

export const TOUR_SCRIPT = [
  {
    t: 0,
    view: 'hero',
    mode: 'solid',
    hour: 9.0,
    caption: '01 · 晨间机械卷被开启 — 64.92 m × 8.73 m 西北节能日光温室全貌',
    isolate: null,
  },
  {
    t: 8,
    view: 'hero',
    mode: 'solid',
    hour: 12.8,
    caption: '02 · 正午全日采光与顶窗卷膜通风 — 后墙蓄热升温',
    isolate: null,
  },
  {
    t: 15,
    view: 'section',
    mode: 'cutaway',
    hour: 13.0,
    caption: '03 · 1-1 建筑剖切 — 580 mm 夹心聚苯板砖墙与双层焊接钢管桁架',
    isolate: null,
  },
  {
    t: 23,
    view: 'hero',
    mode: 'exploded',
    hour: 11.2,
    caption: '04 · 3D 爆炸拆解 — 农膜、卷被、59榀钢桁架、36°后屋面与夹心墙分层展示',
    isolate: null,
  },
  {
    t: 31,
    view: 'interior',
    mode: 'solid',
    hour: 11.8,
    caption: '05 · 深入温室内部 — 6.50 m 无柱采光空间与 1.0 m 间距焊接钢桁架',
    isolate: null,
  },
  {
    t: 38,
    view: 'east',
    mode: 'solid',
    hour: 16.9,
    caption: '06 · 东侧外接门斗 (PVC瓦双坡顶 4.353 m) 与室外检修阶梯 · 傍晚放被保温',
    isolate: null,
  },
];

export function tourStepAt(tSec) {
  const t = ((tSec % TOUR_DURATION) + TOUR_DURATION) % TOUR_DURATION;
  let cur = TOUR_SCRIPT[0];
  let next = TOUR_SCRIPT[1];
  for (let i = 0; i < TOUR_SCRIPT.length; i++) {
    if (t >= TOUR_SCRIPT[i].t) {
      cur = TOUR_SCRIPT[i];
      next = TOUR_SCRIPT[(i + 1) % TOUR_SCRIPT.length];
    }
  }
  const span = next.t > cur.t ? next.t - cur.t : TOUR_DURATION - cur.t;
  const frac = Math.min(1, Math.max(0, (t - cur.t) / Math.max(0.1, span)));
  // Smoothly sweep solar hour during segments 0->1 and 5->end
  let hour = cur.hour;
  if (cur.t === 0) hour = 8.4 + frac * 1.4;       // 08:24 -> 09:48 (watch blanket roll up!)
  else if (cur.t === 8) hour = 11.6 + frac * 2.2;  // 11:36 -> 13:48 (watch top vent open!)
  else if (cur.t === 38) hour = 16.4 + frac * 1.2; // 16:24 -> 17:36 (watch blanket unroll down!)
  return {...cur, hour, frac, t};
}
