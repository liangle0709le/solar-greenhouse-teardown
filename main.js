// Main entry point for the Northwest Energy-Saving Solar Greenhouse 3D Teardown Simulator.
// Bundles cleanly via `node <SKILL_DIR>/sims/build.mjs <project-dir>` into one offline HTML file.
import * as THREE from 'three';
import {createConsole} from './console.js';
import {createGreenhouse} from './greenhouse.js';
import {SUBSYSTEMS, VIEWS, clamp, evaluateGreenhouse, lerp} from './model.js';
import {TIERS, createStage} from './stage.js';
import {tourStepAt} from './tour.js';

const W = 1600;
const H = 900;
const IDLE_RESUME_SEC = 25;

async function boot() {
  document.title = '西北节能型日光温室 · 3D 交互式拆解模拟器';
  const app = document.getElementById('app') || (() => {
    const d = document.createElement('div');
    d.id = 'app';
    document.body.appendChild(d);
    return d;
  })();

  const canvas = document.createElement('canvas');
  canvas.id = 'gl';
  app.appendChild(canvas);

  const stage = createStage({canvas, width: W, height: H});
  const gh = createGreenhouse(stage.clipPlane);
  stage.scene.add(gh.root);

  // Adaptive quality tier
  const isCoarse = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 700;
  let tierIdx = isCoarse ? 2 : 0;
  let scale = 1;
  const fit = () => {
    scale = Math.min(innerWidth / W, innerHeight / H);
    app.style.transform = `translate(${(innerWidth - W * scale) * 0.5}px, ${(innerHeight - H * scale) * 0.5}px) scale(${scale})`;
    const pr = clamp((devicePixelRatio || 1) * scale, 0.85, TIERS[tierIdx].pr);
    stage.resize(W, H, pr);
  };
  stage.setQuality(TIERS[tierIdx]);
  fit();
  addEventListener('resize', fit);

  // Interactive state
  let hour = 9.0;
  let paused = false;
  let mode = 'solid';
  let view = 'hero';
  let showCallouts = true;
  let hudHidden = false;
  let tourOn = true;
  let tourTime = 0;
  let tourCaption = '';
  let idleSec = 0;
  let blanketOverride = null;
  let ventOverride = null;
  let hoverSub = null;
  const visibleSubs = Object.fromEntries(SUBSYSTEMS.map((s) => [s.id, true]));

  // Smooth camera transition targets
  let camTransition = null;
  const flyToView = (viewId) => {
    const v = VIEWS.find((x) => x.id === viewId);
    if (!v) return;
    view = viewId;
    camTransition = {
      p0: stage.camera.position.clone(),
      t0: stage.controls.target.clone(),
      p1: new THREE.Vector3(...v.pos),
      t1: new THREE.Vector3(...v.target),
      u: 0,
    };
  };

  const handControlToUser = () => {
    if (tourOn) {
      tourOn = false;
      camTransition = null;
    }
    idleSec = 0;
  };

  // Pointer & wheel interaction immediately hands control to visitor
  canvas.addEventListener('pointerdown', () => {
    canvas.classList.add('drag');
    handControlToUser();
  });
  addEventListener('pointerup', () => canvas.classList.remove('drag'));
  canvas.addEventListener('wheel', handControlToUser, {passive: true});

  const ui = createConsole(app, {
    onToggleTour() {
      tourOn = !tourOn;
      if (tourOn) {
        blanketOverride = null;
        ventOverride = null;
        SUBSYSTEMS.forEach((s) => (visibleSubs[s.id] = true));
      }
      idleSec = 0;
    },
    onTogglePause() {
      handControlToUser();
      paused = !paused;
    },
    onStepHour(delta) {
      handControlToUser();
      blanketOverride = null;
      ventOverride = null;
      hour = ((hour + delta) % 24 + 24) % 24;
    },
    onReset() {
      blanketOverride = null;
      ventOverride = null;
      mode = 'solid';
      hour = 11.5;
      paused = false;
      SUBSYSTEMS.forEach((s) => (visibleSubs[s.id] = true));
      flyToView('hero');
      idleSec = 0;
    },
    onSetHour(h) {
      handControlToUser();
      hour = h;
    },
    onSetBlanket(val) {
      handControlToUser();
      blanketOverride = val;
    },
    onSetVent(val) {
      handControlToUser();
      ventOverride = val;
    },
    onSetMode(m) {
      handControlToUser();
      mode = m;
      if (m === 'cutaway' && view === 'hero') flyToView('section');
    },
    onToggleSub(id) {
      handControlToUser();
      visibleSubs[id] = !visibleSubs[id];
    },
    onHoverSub(id) {
      hoverSub = id;
    },
    onShowAllSubs() {
      handControlToUser();
      SUBSYSTEMS.forEach((s) => (visibleSubs[s.id] = true));
    },
    onToggleCallouts() {
      handControlToUser();
      showCallouts = !showCallouts;
    },
    onSetView(id) {
      handControlToUser();
      flyToView(id);
    },
  });

  // Keyboard shortcuts
  addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      handControlToUser();
      paused = !paused;
    } else if (e.key === 'h' || e.key === 'H') {
      hudHidden = !hudHidden;
      ui.setHidden(hudHidden);
    } else if (e.key === 'e' || e.key === 'E') {
      handControlToUser();
      mode = mode === 'exploded' ? 'solid' : 'exploded';
    } else if (e.key === 'c' || e.key === 'C') {
      handControlToUser();
      mode = mode === 'cutaway' ? 'solid' : 'cutaway';
    } else if (e.key >= '1' && e.key <= '6') {
      handControlToUser();
      flyToView(VIEWS[Number(e.key) - 1].id);
    }
  });

  // Compile shaders before first draw
  stage.renderer.compile(stage.scene, stage.camera);

  let lastTs = performance.now();
  let lastTourStepT = -1;
  let simElapsed = 0;

  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    simElapsed += dt;

    if (tourOn) {
      tourTime += dt;
      const step = tourStepAt(tourTime);
      tourCaption = step.caption;
      hour = step.hour;
      mode = step.mode;
      if (step.t !== lastTourStepT) {
        lastTourStepT = step.t;
        flyToView(step.view);
      }
    } else {
      idleSec += dt;
      if (!paused) {
        // Gentle real-time solar cycle (~1 hour per 4.5 seconds)
        hour = (hour + dt * 0.22) % 24;
      }
      if (idleSec > IDLE_RESUME_SEC && !paused) {
        tourOn = true;
        blanketOverride = null;
        ventOverride = null;
        lastTourStepT = -1;
      }
    }

    // Smooth camera fly-to easing (cubic-bezier feel)
    if (camTransition) {
      camTransition.u = Math.min(1, camTransition.u + dt * 1.15);
      const u = camTransition.u;
      const ease = 1 - Math.pow(1 - u, 3);
      stage.camera.position.lerpVectors(camTransition.p0, camTransition.p1, ease);
      stage.controls.target.lerpVectors(camTransition.t0, camTransition.t1, ease);
      if (u >= 1) camTransition = null;
    }
    stage.controls.update();

    const phys = evaluateGreenhouse(hour, {blanketOverride, ventOverride});
    stage.updateSun(phys.sunDir, phys.sunUp, phys.solarWm2);
    gh.update({phys, mode, visibleSubs, highlightSub: hoverSub, dt, timeSec: simElapsed});
    stage.render();

    ui.update({
      phys,
      mode,
      view,
      visibleSubs,
      showCallouts,
      paused,
      tourOn,
      tourCaption,
      blanketOverride,
      ventOverride,
      stage,
      anchors: gh.ANCHORS,
    });
  }

  requestAnimationFrame(tick);
}

boot();
