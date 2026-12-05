// Fixed 1600 x 900 scaled architectural HUD following the Teardown skill design language:
// Light studio chrome, one warm solar accent (#d95f1e), live 1-1 cross-section SVG,
// live 24h thermal/solar SVG chart, subsystem toggles, cutaway/exploded controls, camera views & leader callouts.
import {ARCH_PTS, DAILY_CURVE, DIMS, MODES, SUBSYSTEMS, VIEWS, formatHour, sampleArch} from './model.js';

export const C = {
  ink: '#16181b',
  mute: '#6b7280',
  faint: '#cbd0d6',
  line: '#dde1e6',
  panel: 'rgba(250, 250, 251, 0.92)',
  accent: '#d95f1e',
  green: '#2e7d52',
  blue: '#2563eb',
};

const CSS = `
html,body{margin:0;padding:0;background:#ecedef;overflow:hidden;user-select:none}
#app{position:absolute!important;inset:auto!important;left:0;top:0;width:1600px;height:900px;transform-origin:0 0;font-family:Inter,'Microsoft YaHei','PingFang SC',system-ui,sans-serif;color:${C.ink};-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}
#gl{position:absolute;inset:0;width:1600px;height:900px;touch-action:none;cursor:grab}
#gl.drag{cursor:grabbing}
.ui{position:absolute;inset:0;pointer-events:none}
.ui.hidden{opacity:0;pointer-events:none}
.pn{position:absolute;background:${C.panel};border:1px solid ${C.line};box-shadow:0 2px 8px rgba(20,24,30,.05);backdrop-filter:blur(6px)}
.cp{font-size:10px;font-weight:700;letter-spacing:1.3px;text-transform:uppercase;white-space:nowrap}
.mu{color:${C.mute}}
.mono{font-family:'JetBrains Mono',monospace}
.tb{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:26px;padding:0 10px;font-size:10.5px;font-weight:600;letter-spacing:.4px;border:1px solid ${C.line};background:#fff;color:${C.ink};cursor:pointer;pointer-events:auto;transition:background .15s,border-color .15s,color .15s;white-space:nowrap}
.tb:hover{background:#f3f4f6;border-color:#c2c7ce}
.tb.on{background:${C.accent};color:#fff;border-color:${C.accent}}
.tb.sub-on{background:#fff;color:${C.ink};border-color:${C.ink}}
.tb.sub-off{background:#f1f2f4;color:#9ca3af;border-color:${C.line};text-decoration:line-through}
.tb .dot{width:7px;height:7px;border-radius:50%;display:inline-block}
.tourchip{position:absolute;left:800px;top:22px;transform:translateX(-50%);display:flex;align-items:center;gap:8px;height:28px;padding:0 14px;border:1px solid ${C.line};background:rgba(255,255,255,.95);color:${C.ink};font-size:11px;font-weight:600;letter-spacing:.4px;white-space:nowrap;cursor:pointer;pointer-events:auto;box-shadow:0 2px 6px rgba(20,24,30,.06)}
.tourchip i{display:block;width:7px;height:7px;border-radius:50%;background:${C.accent}}
.tourchip.on i{animation:blink 1.2s steps(2) infinite}
@keyframes blink{50%{opacity:.2}}
.slider-row{display:flex;align-items:center;gap:8px;pointer-events:auto}
.slider-row input[type=range]{flex:1;accent-color:${C.accent};cursor:pointer;height:4px}
.call{position:absolute;pointer-events:none;white-space:nowrap;transition:opacity .2s}
.call b{display:block;font-size:12px;font-weight:700;color:${C.ink};background:rgba(255,255,255,.88);padding:1px 6px;border-left:2.5px solid ${C.accent}}
.call span{display:block;font-size:9px;font-weight:600;letter-spacing:.8px;color:${C.mute};padding:1px 6px;background:rgba(255,255,255,.78)}
.hint{position:fixed;left:0;right:0;bottom:10px;text-align:center;font:600 11px 'JetBrains Mono',monospace;color:#7a818b;pointer-events:none;display:none}
@media (orientation:portrait) and (max-width:760px){.hint{display:block}}
`;

const el = (html) => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild;
};

export function createConsole(app, callbacks) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const ui = el(`<div class="ui"></div>`);
  app.appendChild(ui);
  const add = (html) => {
    const n = el(html);
    ui.appendChild(n);
    return n;
  };

  // Top center auto-tour status chip
  const tourChip = add(`<div class="tourchip on"><i></i><span id="tour-txt">自动导览中 · 点击任意处接管控制</span></div>`);
  tourChip.addEventListener('click', () => callbacks.onToggleTour());

  // ============================================================================
  // TOP-LEFT: Title, Spec Bar & Live Solar Clock
  // ============================================================================
  add(`<div style="position:absolute;left:28px;top:24px;width:44px;height:3.5px;background:${C.accent}"></div>`);
  add(`<div style="position:absolute;left:28px;top:36px;font-size:24px;font-weight:800;letter-spacing:-.3px">西北节能型日光温室 <span style="color:${C.accent}">·</span> 3D 拆解</div>`);
  add(`<div class="cp mu" style="position:absolute;left:28px;top:70px;font-size:9.8px">64.92 × 8.73 M &nbsp;•&nbsp; 脊高 4.00 M &nbsp;•&nbsp; 栽培 437.44 M² &nbsp;•&nbsp; 59 榀双层钢桁架</div>`);

  const clockBig = add(`<div class="mono" style="position:absolute;left:26px;top:94px;font-size:48px;font-weight:800;letter-spacing:-2px;color:${C.accent};line-height:1">12:00</div>`);
  const statusTag = add(`<div style="position:absolute;left:186px;top:102px;font-size:12.5px;font-weight:700;color:${C.ink}"></div>`);
  const statusSub = add(`<div class="cp mu" style="position:absolute;left:186px;top:122px;font-size:9px"></div>`);
  add(`<div style="position:absolute;left:28px;top:150px;width:300px;height:1px;background:${C.faint}"></div>`);

  // ============================================================================
  // LEFT MIDDLE: Live 1-1 Cross-Section SVG (driven by same ARCH_PTS + solar/blanket/vent state)
  // ============================================================================
  add(`<div class="pn" style="left:28px;top:164px;width:300px;height:254px"></div>`);
  add(`<div class="cp" style="position:absolute;left:40px;top:175px">1-1 实时建筑剖面 SECTION</div>`);
  const secSunTxt = add(`<div class="cp mu mono" style="position:absolute;right:${1600 - 316}px;top:175px"></div>`);
  const secSvg = add(`<svg style="position:absolute;left:38px;top:196px" width="280" height="170" viewBox="0 0 280 170"></svg>`);
  add(`<div style="position:absolute;left:40px;top:372px;width:276px;height:1px;background:${C.line}"></div>`);
  add(`<div style="position:absolute;left:40px;top:380px;font-size:10px;color:${C.mute}">前跨 <b style="color:${C.ink}">6.50m</b> · 后坡 <b style="color:${C.ink}">1.62m (36°)</b> · 夹心墙 <b style="color:${C.ink}">580mm</b></div>`);
  add(`<div style="position:absolute;left:40px;top:397px;font-size:10px;color:${C.mute}">保温层 <b style="color:#b45309">100mm 聚苯板</b> · 后墙净高 <b style="color:${C.ink}">2.64m</b></div>`);

  // ============================================================================
  // LEFT BOTTOM: Solar Time Transport & Mechanism Controls
  // ============================================================================
  add(`<div class="pn" style="left:28px;top:736px;width:300px;height:138px;padding:10px 12px;box-sizing:border-box;display:flex;flex-direction:column;gap:8px;pointer-events:auto">
    <div style="display:flex;gap:6px">
      <button id="btn-pause" class="tb on" style="flex:1.3">❚❚ 暂停</button>
      <button id="btn-prev" class="tb" style="flex:1">−1h</button>
      <button id="btn-next" class="tb" style="flex:1">+1h</button>
      <button id="btn-reset" class="tb" style="flex:0.9">重置</button>
    </div>
    <div class="slider-row">
      <span class="cp" style="width:62px">太阳时</span>
      <input id="sl-hour" type="range" min="0" max="24" step="0.05" value="11.5"/>
      <span id="val-hour" class="cp mono" style="width:40px;text-align:right">11:30</span>
    </div>
    <div class="slider-row">
      <span class="cp" style="width:62px">卷被开度</span>
      <input id="sl-blanket" type="range" min="0" max="100" step="1" value="100"/>
      <span id="val-blanket" class="cp mono" style="width:40px;text-align:right">AUTO</span>
    </div>
    <div class="slider-row">
      <span class="cp" style="width:62px">顶窗通风</span>
      <input id="sl-vent" type="range" min="0" max="100" step="1" value="0"/>
      <span id="val-vent" class="cp mono" style="width:40px;text-align:right">AUTO</span>
    </div>
  </div>`);

  const btnPause = ui.querySelector('#btn-pause');
  const slHour = ui.querySelector('#sl-hour');
  const valHour = ui.querySelector('#val-hour');
  const slBlanket = ui.querySelector('#sl-blanket');
  const valBlanket = ui.querySelector('#val-blanket');
  const slVent = ui.querySelector('#sl-vent');
  const valVent = ui.querySelector('#val-vent');

  btnPause.addEventListener('click', () => callbacks.onTogglePause());
  ui.querySelector('#btn-prev').addEventListener('click', () => callbacks.onStepHour(-1));
  ui.querySelector('#btn-next').addEventListener('click', () => callbacks.onStepHour(1));
  ui.querySelector('#btn-reset').addEventListener('click', () => callbacks.onReset());
  slHour.addEventListener('input', (e) => callbacks.onSetHour(parseFloat(e.target.value)));
  slBlanket.addEventListener('input', (e) => callbacks.onSetBlanket(parseFloat(e.target.value) / 100));
  slVent.addEventListener('input', (e) => callbacks.onSetVent(parseFloat(e.target.value) / 100));

  // ============================================================================
  // RIGHT TOP: Live Thermal Readouts + 24h Curve SVG
  // ============================================================================
  add(`<div class="pn" style="right:28px;top:24px;width:300px;height:366px;padding:12px 14px;box-sizing:border-box">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <span class="cp">冬季典型日热工监测</span>
      <span class="cp mu mono">38°N WINTER</span>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">
      <div style="background:#fff;border:1px solid ${C.line};padding:7px 9px">
        <div class="cp mu" style="font-size:8.8px">室内温度 T_IN</div>
        <div id="rd-tin" class="mono" style="font-size:22px;font-weight:800;color:${C.accent};margin-top:2px">24.5°C</div>
      </div>
      <div style="background:#fff;border:1px solid ${C.line};padding:7px 9px">
        <div class="cp mu" style="font-size:8.8px">室外温度 T_OUT</div>
        <div id="rd-tout" class="mono" style="font-size:22px;font-weight:800;color:${C.blue};margin-top:2px">-2.1°C</div>
      </div>
      <div style="background:#fff;border:1px solid ${C.line};padding:7px 9px">
        <div class="cp mu" style="font-size:8.8px">太阳辐射 SOLAR</div>
        <div id="rd-solar" class="mono" style="font-size:17px;font-weight:700;color:${C.ink};margin-top:2px">680 W/m²</div>
      </div>
      <div style="background:#fff;border:1px solid ${C.line};padding:7px 9px">
        <div class="cp mu" style="font-size:8.8px">后墙蓄热 WALL</div>
        <div id="rd-wall" class="mono" style="font-size:17px;font-weight:700;color:${C.green};margin-top:2px">210 kWh</div>
      </div>
    </div>
    <div class="cp" style="margin-top:12px;margin-bottom:4px;display:flex;justify-content:space-between">
      <span>24H 温差与辐射曲线</span>
      <span style="font-weight:500;color:${C.mute}"><span style="color:${C.accent}">■</span> 室内 &nbsp;<span style="color:${C.blue}">■</span> 室外</span>
    </div>
    <svg id="chart-svg" width="272" height="142" viewBox="0 0 272 142"></svg>
    <div style="margin-top:4px;font-size:9.5px;color:${C.mute};display:flex;justify-content:space-between">
      <span>建筑面积 <b style="color:${C.ink}">${DIMS.buildingArea}m²</b></span>
      <span>门斗 <b style="color:${C.ink}">${DIMS.opRoomArea}m²</b></span>
      <span>采光率 <b id="rd-light" style="color:${C.accent}">72%</b></span>
    </div>
  </div>`);

  const rdTin = ui.querySelector('#rd-tin');
  const rdTout = ui.querySelector('#rd-tout');
  const rdSolar = ui.querySelector('#rd-solar');
  const rdWall = ui.querySelector('#rd-wall');
  const rdLight = ui.querySelector('#rd-light');
  const chartSvg = ui.querySelector('#chart-svg');

  // ============================================================================
  // BOTTOM CENTER: Teardown Mode Switch + 6 Subsystem Buttons
  // ============================================================================
  const botCenter = add(`<div class="pn" style="left:344px;top:772px;width:724px;height:102px;padding:10px 12px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between">
    <div style="display:flex;align-items:center;justify-content:space-between">
      <div style="display:flex;align-items:center;gap:6px">
        <span class="cp mu" style="margin-right:4px">拆解模式</span>
        <div id="mode-btns" style="display:flex;gap:5px"></div>
      </div>
      <div style="display:flex;align-items:center;gap:6px">
        <button id="btn-callouts" class="tb on">标注 CALLOUTS</button>
        <button id="btn-showall" class="tb">全部显示</button>
      </div>
    </div>
    <div style="display:flex;align-items:center;gap:6px">
      <span class="cp mu" style="margin-right:2px">子系统</span>
      <div id="sub-btns" style="display:flex;gap:5px;flex-wrap:nowrap"></div>
    </div>
  </div>`);

  const modeBtns = {};
  const modeWrap = botCenter.querySelector('#mode-btns');
  for (const m of MODES) {
    const b = el(`<button class="tb">${m.label}</button>`);
    b.addEventListener('click', () => callbacks.onSetMode(m.id));
    modeWrap.appendChild(b);
    modeBtns[m.id] = b;
  }

  const subBtns = {};
  const subWrap = botCenter.querySelector('#sub-btns');
  for (const s of SUBSYSTEMS) {
    const b = el(`<button class="tb sub-on" title="${s.en}"><span class="dot" style="background:${s.accent}"></span>${s.name}</button>`);
    b.addEventListener('click', () => callbacks.onToggleSub(s.id));
    b.addEventListener('mouseenter', () => callbacks.onHoverSub(s.id));
    b.addEventListener('mouseleave', () => callbacks.onHoverSub(null));
    subWrap.appendChild(b);
    subBtns[s.id] = b;
  }
  const btnCallouts = botCenter.querySelector('#btn-callouts');
  btnCallouts.addEventListener('click', () => callbacks.onToggleCallouts());
  botCenter.querySelector('#btn-showall').addEventListener('click', () => callbacks.onShowAllSubs());

  // ============================================================================
  // BOTTOM RIGHT: 6 Architectural Camera Views
  // ============================================================================
  const camPanel = add(`<div class="pn" style="right:28px;top:772px;width:486px;height:102px;padding:10px 12px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <span class="cp mu">建筑相机视角 CAMERA VIEWS</span>
      <span class="cp mu mono" style="font-size:9px">DRAG ORBIT · SCROLL ZOOM · H HIDE</span>
    </div>
    <div id="view-btns" style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px"></div>
  </div>`);

  const viewBtns = {};
  const viewWrap = camPanel.querySelector('#view-btns');
  for (const v of VIEWS) {
    const b = el(`<button class="tb">${v.label}</button>`);
    b.addEventListener('click', () => callbacks.onSetView(v.id));
    viewWrap.appendChild(b);
    viewBtns[v.id] = b;
  }

  // ============================================================================
  // 3D CALLOUTS LAYER (SVG leaders + crisp architectural labels)
  // ============================================================================
  const callSvg = add(`<svg style="position:absolute;inset:0;pointer-events:none" width="1600" height="900"></svg>`);
  const CALL_SPECS = [
    {id: 'arch', title: '前屋面采光弧线', sub: '14点精准坐标 · 脊高 4.00 m', dx: -95, dy: -62},
    {id: 'truss', title: '焊接双层钢管桁架', sub: '59 榀 @ 1.0 m · 室内无柱', dx: -120, dy: -46},
    {id: 'wall', title: '580 mm 夹心保温墙', sub: '240砖 + 100聚苯板 + 240砖', dx: -115, dy: -56},
    {id: 'blanket', title: '机械外保温卷被', sub: '自动昼卷夜铺 · 蓄热节能', dx: 45, dy: -58},
    {id: 'opRoom', title: '东侧外接门斗', sub: '4×3 m · PVC瓦双坡顶 4.353 m', dx: 35, dy: -52},
    {id: 'stairs', title: '室外检修阶梯', sub: '10 级踏步 · 宽 370 mm 高 2.15 m', dx: 40, dy: 28},
  ];
  const callEls = {};
  for (const c of CALL_SPECS) {
    const node = add(`<div class="call"><b>${c.title}</b><span>${c.sub}</span></div>`);
    callEls[c.id] = {spec: c, el: node};
  }

  // Mobile portrait hint
  const hint = el(`<div class="hint">建议横屏浏览以获得完整 3D 拆解控制台体验</div>`);
  document.body.appendChild(hint);

  // ============================================================================
  // STATIC CHART PATHS (precomputed once from DAILY_CURVE)
  // ============================================================================
  const cx = (h) => 24 + (h / 24) * 238;
  const cyT = (t) => 118 - ((t + 16) / 50) * 102; // -16 C .. +34 C
  const cyS = (w) => 118 - (w / 850) * 95;

  const pathTin = DAILY_CURVE.map((p, i) => `${i === 0 ? 'M' : 'L'}${cx(p.h).toFixed(1)},${cyT(p.tIn).toFixed(1)}`).join(' ');
  const pathTout = DAILY_CURVE.map((p, i) => `${i === 0 ? 'M' : 'L'}${cx(p.h).toFixed(1)},${cyT(p.tOut).toFixed(1)}`).join(' ');
  const pathSolarArea =
    `M${cx(0).toFixed(1)},118 ` +
    DAILY_CURVE.map((p) => `L${cx(p.h).toFixed(1)},${cyS(p.solarWm2).toFixed(1)}`).join(' ') +
    ` L${cx(24).toFixed(1)},118 Z`;

  // Section SVG mapping: d in [-0.3 .. 8.8] -> x in [18 .. 264], h in [0 .. 4.6] -> y in [150 .. 18]
  const sx = (d) => 18 + ((d + 0.3) / 9.2) * 244;
  const sy = (h) => 150 - (h / 4.6) * 128;
  const archPathD = ARCH_PTS.map(([d, h], i) => `${i === 0 ? 'M' : 'L'}${sx(d).toFixed(1)},${sy(h).toFixed(1)}`).join(' ');

  function update({phys, mode, view, visibleSubs, showCallouts, paused, tourOn, tourCaption, blanketOverride, ventOverride, stage, anchors}) {
    clockBig.textContent = formatHour(phys.hour);
    statusTag.textContent = phys.statusText;
    statusSub.textContent = phys.statusEn;

    tourChip.classList.toggle('on', tourOn);
    tourChip.querySelector('#tour-txt').textContent = tourOn
      ? `自动导览 · ${tourCaption}`
      : '手动探索模式 · 点击恢复自动导览';

    btnPause.textContent = paused ? '▶ 继续' : '❚❚ 暂停';
    btnPause.classList.toggle('on', !paused);
    slHour.value = phys.hour.toFixed(2);
    valHour.textContent = formatHour(phys.hour);

    slBlanket.value = Math.round(phys.blanketOpen * 100);
    valBlanket.textContent = blanketOverride == null ? `${Math.round(phys.blanketOpen * 100)}%` : `${Math.round(phys.blanketOpen * 100)}%*`;
    slVent.value = Math.round(phys.ventOpen * 100);
    valVent.textContent = ventOverride == null ? `${Math.round(phys.ventOpen * 100)}%` : `${Math.round(phys.ventOpen * 100)}%*`;

    rdTin.textContent = `${phys.tIn.toFixed(1)}°C`;
    rdTout.textContent = `${phys.tOut.toFixed(1)}°C`;
    rdSolar.textContent = `${phys.solarWm2} W/m²`;
    rdWall.textContent = `${Math.round(phys.wallHeat)} kWh`;
    rdLight.textContent = `${phys.lightPct}%`;

    // Mode, subsystem, view button states
    for (const [id, b] of Object.entries(modeBtns)) b.classList.toggle('on', id === mode);
    for (const [id, b] of Object.entries(viewBtns)) b.classList.toggle('on', id === view);
    for (const [id, b] of Object.entries(subBtns)) {
      const vis = visibleSubs[id] !== false;
      b.classList.toggle('sub-on', vis);
      b.classList.toggle('sub-off', !vis);
    }
    btnCallouts.classList.toggle('on', showCallouts);

    // ---- Redraw live 1-1 Cross-Section SVG ----
    secSunTxt.textContent = phys.sunUp ? `SUN ${phys.sunAltDeg.toFixed(0)}°` : 'NIGHT';
    const uRoll = 0.02 + 0.91 * phys.blanketOpen;
    const sRoll = sampleArch(uRoll);
    // Build blanket arc path from uRoll to 0.97
    let blanketPath = '';
    if (uRoll < 0.91) {
      const pts = [];
      for (let k = 0; k <= 12; k++) {
        const s = sampleArch(uRoll + (k / 12) * (0.97 - uRoll));
        pts.push(`${k === 0 ? 'M' : 'L'}${sx(s.d + s.nd * 0.14).toFixed(1)},${sy(s.h + s.nh * 0.14).toFixed(1)}`);
      }
      blanketPath = `<path d="${pts.join(' ')}" fill="none" stroke="#2e7d52" stroke-width="3.2" stroke-linecap="round"/>`;
    }
    // Solar rays entering through open arch
    let raysSvg = '';
    if (phys.sunUp && phys.blanketOpen > 0.15) {
      const ang = (Math.max(12, phys.sunAltDeg) * Math.PI) / 180;
      const dx = Math.cos(ang) * 4.2;
      const dy = Math.sin(ang) * 4.2;
      for (const uRay of [0.22, 0.45, 0.68]) {
        if (uRay > uRoll) continue;
        const sr = sampleArch(uRay);
        const x1 = sx(sr.d - dx * 0.45), y1 = sy(sr.h + dy * 0.45);
        const x2 = sx(Math.min(8.0, sr.d + dx * 0.85)), y2 = sy(Math.max(0.05, sr.h - dy * 0.85));
        raysSvg += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${C.accent}" stroke-width="1.2" stroke-dasharray="3 2" opacity="0.72"/>`;
      }
    }
    // Vent arrow if open
    const ventSvg =
      phys.ventOpen > 0.1
        ? `<path d="M${sx(5.8).toFixed(1)},${sy(3.7).toFixed(1)} L${sx(5.4).toFixed(1)},${sy(4.45).toFixed(1)}" stroke="${C.accent}" stroke-width="2" stroke-linecap="round"/>`
        : '';

    const rollRpx = 2.8 + phys.blanketOpen * 3.8;
    secSvg.innerHTML = `
      <line x1="10" y1="${sy(0)}" x2="270" y2="${sy(0)}" stroke="#9ca3af" stroke-width="1.2"/>
      <rect x="${sx(0.15)}" y="${sy(0)}" width="${sx(7.32) - sx(0.15)}" height="6" fill="#a88c6c" opacity="0.65"/>
      <rect x="${sx(7.32)}" y="${sy(0.08)}" width="${sx(8.0) - sx(7.32)}" height="${sy(0) - sy(0.08) + 4}" fill="#94a3b8"/>
      <!-- 580mm composite back wall: inner brick + 100mm EPS + outer brick -->
      <rect x="${sx(8.00)}" y="${sy(2.641)}" width="${sx(8.24) - sx(8.00)}" height="${sy(0) - sy(2.641)}" fill="#b8b2a6"/>
      <rect x="${sx(8.24)}" y="${sy(2.641)}" width="${sx(8.34) - sx(8.24)}" height="${sy(0) - sy(2.641)}" fill="#f4cf65"/>
      <rect x="${sx(8.34)}" y="${sy(2.641)}" width="${sx(8.58) - sx(8.34)}" height="${sy(0) - sy(2.641)}" fill="#cdc7bc"/>
      <rect x="${sx(8.00)}" y="${sy(2.828)}" width="${sx(8.58) - sx(8.00)}" height="${sy(2.641) - sy(2.828)}" fill="#94a3b8"/>
      <!-- 36 deg back roof -->
      <line x1="${sx(6.50)}" y1="${sy(4.000)}" x2="${sx(8.48)}" y2="${sy(2.58)}" stroke="#5c6672" stroke-width="4.5" stroke-linecap="round"/>
      <!-- Front arch & inner truss chord -->
      <path d="${archPathD}" fill="none" stroke="#3b82f6" stroke-width="2.2"/>
      <path d="${archPathD}" fill="none" stroke="#64748b" stroke-width="1" stroke-dasharray="3 2" transform="translate(4, 5)"/>
      ${raysSvg}
      ${blanketPath}
      <circle cx="${sx(sRoll.d + sRoll.nd * 0.22).toFixed(1)}" cy="${sy(sRoll.h + sRoll.nh * 0.22).toFixed(1)}" r="${rollRpx.toFixed(1)}" fill="#2e7d52" stroke="#fff" stroke-width="1"/>
      ${ventSvg}
      <text x="${sx(6.50) - 18}" y="${sy(4.000) - 6}" font-size="9" font-family="JetBrains Mono" fill="${C.ink}">4.00m</text>
      <text x="${sx(0.0) - 2}" y="164" font-size="8.5" font-family="JetBrains Mono" fill="${C.mute}">A(南)</text>
      <text x="${sx(8.0) - 8}" y="164" font-size="8.5" font-family="JetBrains Mono" fill="${C.mute}">C/D(北)</text>
    `;

    // ---- Redraw live 24h Curve SVG ----
    const curX = cx(phys.hour);
    chartSvg.innerHTML = `
      <line x1="24" y1="${cyT(0)}" x2="262" y2="${cyT(0)}" stroke="#cbd5e1" stroke-dasharray="3 2" stroke-width="1"/>
      <line x1="24" y1="118" x2="262" y2="118" stroke="#cbd5e1" stroke-width="1"/>
      <path d="${pathSolarArea}" fill="${C.accent}" opacity="0.11"/>
      <path d="${pathTout}" fill="none" stroke="${C.blue}" stroke-width="1.6"/>
      <path d="${pathTin}" fill="none" stroke="${C.accent}" stroke-width="2.2"/>
      <line x1="${curX.toFixed(1)}" y1="12" x2="${curX.toFixed(1)}" y2="122" stroke="${C.ink}" stroke-width="1" stroke-dasharray="2 2"/>
      <circle cx="${curX.toFixed(1)}" cy="${cyT(phys.tIn).toFixed(1)}" r="4" fill="${C.accent}" stroke="#fff" stroke-width="1.5"/>
      <circle cx="${curX.toFixed(1)}" cy="${cyT(phys.tOut).toFixed(1)}" r="3.2" fill="${C.blue}" stroke="#fff" stroke-width="1.2"/>
      <text x="2" y="${cyT(30) + 3}" font-size="8.5" font-family="JetBrains Mono" fill="${C.mute}">30°</text>
      <text x="6" y="${cyT(0) + 3}" font-size="8.5" font-family="JetBrains Mono" fill="${C.mute}">0°</text>
      <text x="2" y="${cyT(-12) + 3}" font-size="8.5" font-family="JetBrains Mono" fill="${C.mute}">-12</text>
      <text x="${cx(0) - 4}" y="133" font-size="8.5" font-family="JetBrains Mono" fill="${C.mute}">00h</text>
      <text x="${cx(6) - 6}" y="133" font-size="8.5" font-family="JetBrains Mono" fill="${C.mute}">06h</text>
      <text x="${cx(12) - 6}" y="133" font-size="8.5" font-family="JetBrains Mono" fill="${C.mute}">12h</text>
      <text x="${cx(18) - 6}" y="133" font-size="8.5" font-family="JetBrains Mono" fill="${C.mute}">18h</text>
      <text x="${cx(24) - 12}" y="133" font-size="8.5" font-family="JetBrains Mono" fill="${C.mute}">24h</text>
    `;

    // ---- Project & Update 3D Leader Callouts with collision avoidance ----
    let lines = '';
    const placed = [];
    for (const [id, item] of Object.entries(callEls)) {
      const anchor = anchors[id];
      if (!showCallouts || !anchor) {
        item.el.style.opacity = '0';
        continue;
      }
      const p = stage.project(anchor);
      const inSafeZone = p.visible && p.x > 335 && p.x < 1245 && p.y > 68 && p.y < 730;
      if (!inSafeZone) {
        item.el.style.opacity = '0';
        continue;
      }
      let lx = Math.max(348, Math.min(1080, p.x + item.spec.dx));
      let ly = Math.max(68, Math.min(700, p.y + item.spec.dy));
      for (const prev of placed) {
        if (Math.abs(lx - prev.lx) < 175 && Math.abs(ly - prev.ly) < 44) {
          ly = prev.ly + (ly >= prev.ly ? 46 : -46);
          ly = Math.max(68, Math.min(700, ly));
        }
      }
      placed.push({lx, ly});
      item.el.style.opacity = '1';
      item.el.style.left = `${lx.toFixed(0)}px`;
      item.el.style.top = `${ly.toFixed(0)}px`;
      lines += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.2" fill="${C.accent}" stroke="#fff" stroke-width="1.2"/>`;
      lines += `<polyline points="${p.x.toFixed(1)},${p.y.toFixed(1)} ${(lx + 6).toFixed(1)},${(ly + 14).toFixed(1)}" fill="none" stroke="${C.ink}" stroke-width="1" opacity="0.65"/>`;
    }
    callSvg.innerHTML = lines;
  }

  return {
    root: ui,
    setHidden: (h) => ui.classList.toggle('hidden', h),
    update,
  };
}
