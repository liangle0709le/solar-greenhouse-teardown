// Pure mathematical & thermal/solar model for the Northwest Energy-Saving Solar Greenhouse.
// All dimensions come directly from the 5-page architectural & structural drawings (mm -> m).
// No Three.js dependency: every 3D pose, SVG diagram, and numeric readout reads from here.

export const DIMS = {
  totalLength: 64.92,
  totalWidth: 8.73,
  greenhouseNetLength: 59.76,
  axisSpanX: 60.0,
  frontSpan: 6.50,
  backRoofHoriz: 1.62,
  backRoofAngleDeg: 36,
  ridgeHeight: 4.000,
  backWallInnerHeight: 2.641,
  backWallTopHeight: 2.828,
  wallThick: 0.58,
  brickLayer: 0.24,
  epsLayer: 0.10,
  cultivationWidth: 7.32,
  walkwayWidth: 0.68,
  opRoomLength: 4.00,
  opRoomWidth: 3.00,
  opRoomEaveHeight: 2.653,
  opRoomRidgeHeight: 4.353,
  stairLength: 3.30,
  stairWidth: 0.37,
  stairHeight: 2.150,
  buildingArea: 531.83,
  cultivationArea: 437.44,
  opRoomArea: 10.38,
  trussCount: 59,
  trussSpacing: 1.0,
  zAxisA: 4.20, // Three.js Z for Axis A (south foot); north is -Z: z = zAxisA - d
};

// Exact 14-point front arch curve from Drawing Page 5 (骨架图): [d_from_axisA_m, height_m]
export const ARCH_PTS = [
  [0.0, 0.000],
  [0.5, 1.313],
  [1.0, 1.800],
  [1.5, 2.164],
  [2.0, 2.450],
  [2.5, 2.687],
  [3.0, 2.901],
  [3.5, 3.108],
  [4.0, 3.304],
  [4.5, 3.478],
  [5.0, 3.633],
  [5.5, 3.771],
  [6.0, 3.892],
  [6.5, 4.000],
];

// Precompute cumulative arc length along ARCH_PTS
export const ARCH_ARC = (() => {
  const s = [0];
  for (let i = 1; i < ARCH_PTS.length; i++) {
    const dd = ARCH_PTS[i][0] - ARCH_PTS[i - 1][0];
    const dh = ARCH_PTS[i][1] - ARCH_PTS[i - 1][1];
    s.push(s[i - 1] + Math.hypot(dd, dh));
  }
  return s;
})();
export const ARCH_TOTAL_LEN = ARCH_ARC[ARCH_ARC.length - 1];

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};

export const dToZ = (d) => DIMS.zAxisA - d;

/** Sample front arch at normalized arc parameter u in [0, 1] (0 = south foot, 1 = ridge). */
export function sampleArch(u) {
  const target = clamp(u, 0, 1) * ARCH_TOTAL_LEN;
  let i = 0;
  while (i < ARCH_ARC.length - 2 && ARCH_ARC[i + 1] < target) i++;
  const segLen = Math.max(1e-6, ARCH_ARC[i + 1] - ARCH_ARC[i]);
  const t = clamp((target - ARCH_ARC[i]) / segLen, 0, 1);
  const [d0, h0] = ARCH_PTS[i];
  const [d1, h1] = ARCH_PTS[i + 1];
  const d = lerp(d0, d1, t);
  const h = lerp(h0, h1, t);
  // Tangent along increasing d (towards north & up)
  const td = (d1 - d0) / segLen;
  const th = (h1 - h0) / segLen;
  // Outward normal in (d, h) plane points towards south (-d) and up (+h)
  const nd = -th;
  const nh = td;
  return {d, h, z: dToZ(d), td, th, nd, nh};
}

/** Interpolate d on front arch for a given height h. */
export function archDForHeight(hTarget) {
  for (let i = 0; i < ARCH_PTS.length - 1; i++) {
    const [d0, h0] = ARCH_PTS[i];
    const [d1, h1] = ARCH_PTS[i + 1];
    if (hTarget >= h0 && hTarget <= h1) {
      const t = (hTarget - h0) / Math.max(1e-6, h1 - h0);
      return lerp(d0, d1, t);
    }
  }
  return ARCH_PTS[ARCH_PTS.length - 1][0];
}

// 6 subsystems matching architectural drawings
export const SUBSYSTEMS = [
  {id: 'film', name: '前屋面农膜', en: 'FRONT FILM & VENT', accent: '#3b82f6'},
  {id: 'blanket', name: '外保温卷被', en: 'BLANKET ROLLER', accent: '#2e7d52'},
  {id: 'trusses', name: '双层钢桁架', en: 'STEEL TRUSSES (59)', accent: '#d95f1e'},
  {id: 'backRoof', name: '后屋面保温', en: '36° BACK ROOF', accent: '#64748b'},
  {id: 'walls', name: '夹心保温墙', en: '580MM COMPOSITE WALL', accent: '#b45309'},
  {id: 'opRoom', name: '东侧门斗', en: 'EAST OP ROOM & STAIRS', accent: '#2563eb'},
];

export const MODES = [
  {id: 'solid', label: '实景 SOLID'},
  {id: 'cutaway', label: '剖切 CUTAWAY'},
  {id: 'exploded', label: '拆解 EXPLODED'},
];

export const VIEWS = [
  {id: 'hero', label: '总览 HERO', pos: [52, 25, 50], target: [2, 2.8, 0]},
  {id: 'south', label: '南立面 SOUTH', pos: [2, 5.5, 58], target: [2, 2.2, 0]},
  {id: 'east', label: '东立面 EAST', pos: [50, 7.5, 11], target: [31.5, 2.2, -0.8]},
  {id: 'section', label: '1-1剖面 SECTION', pos: [24, 5.0, 9.5], target: [0, 2.1, 0]},
  {id: 'interior', label: '室内桁架 INSIDE', pos: [-22, 1.85, 0.3], target: [12, 2.5, -0.5]},
  {id: 'top', label: '平面总图 PLAN', pos: [2, 62, 14], target: [2, 0, 0]},
];

/**
 * Evaluate complete physical & operational state of the greenhouse from solar hour [0..24].
 * Typical Northwest China winter clear day (latitude ~38°N, winter solstice period).
 */
export function evaluateGreenhouse(hourRaw, opts = {}) {
  const hour = ((hourRaw % 24) + 24) % 24;
  // Sunrise ~07:45, Sunset ~17:15 (winter northwest China)
  const solarNoon = 12.5;
  const halfDay = 4.75;
  const dayPhase = (hour - solarNoon) / halfDay; // -1 at sunrise, 0 at noon, +1 at sunset
  const sunUp = Math.abs(dayPhase) < 1.0;

  // Max winter solar altitude ~29 deg, azimuth sweeps from SE (-55 deg) to SW (+55 deg)
  const sunAltDeg = sunUp ? 29.0 * Math.pow(Math.cos(dayPhase * Math.PI * 0.5), 1.15) : -8.0;
  const sunAzDeg = clamp(dayPhase * 58.0, -68, 68);
  const altRad = (sunAltDeg * Math.PI) / 180;
  const azRad = (sunAzDeg * Math.PI) / 180;

  // Sun direction vector pointing FROM origin TOWARDS sun (Three.js: +Z south, +X east, +Y up)
  // Morning (az < 0) -> East (+X), Afternoon (az > 0) -> West (-X)
  const sunDir = [
    -Math.sin(azRad) * Math.cos(altRad),
    Math.sin(Math.max(altRad, 0.08)),
    Math.cos(azRad) * Math.cos(altRad),
  ];

  // Clear-sky direct solar irradiance on horizontal/tilted south plane (W/m2)
  const solarWm2 = sunUp ? Math.round(760 * Math.pow(Math.cos(dayPhase * Math.PI * 0.5), 1.35)) : 0;

  // Mechanical external insulation blanket schedule:
  // Unrolls open (rolls up to ridge) 08:30 -> 09:30; closes down over roof 16:30 -> 17:30
  let autoBlanketOpen = 0;
  if (hour >= 8.5 && hour < 9.5) {
    autoBlanketOpen = smoothstep(8.5, 9.5, hour);
  } else if (hour >= 9.5 && hour < 16.5) {
    autoBlanketOpen = 1.0;
  } else if (hour >= 16.5 && hour < 17.5) {
    autoBlanketOpen = 1.0 - smoothstep(16.5, 17.5, hour);
  } else {
    autoBlanketOpen = 0.0;
  }
  const blanketOpen = opts.blanketOverride != null ? clamp(opts.blanketOverride, 0, 1) : autoBlanketOpen;

  // Top ridge vent opening schedule (11:30 -> 14:30 when interior temperature peaks)
  let autoVentOpen = 0;
  if (hour >= 11.3 && hour < 12.1) {
    autoVentOpen = smoothstep(11.3, 12.1, hour);
  } else if (hour >= 12.1 && hour < 14.0) {
    autoVentOpen = 1.0;
  } else if (hour >= 14.0 && hour < 14.9) {
    autoVentOpen = 1.0 - smoothstep(14.0, 14.9, hour);
  }
  const ventOpen = opts.ventOverride != null ? clamp(opts.ventOverride, 0, 1) : autoVentOpen;

  // Outdoor winter ambient temperature (-12.5 C at 06:30 to +1.8 C at 14:30)
  const tOut = -5.4 + 7.1 * Math.sin(((hour - 9.0) / 24) * Math.PI * 2);

  // Indoor temperature driven by solar gain * blanketOpen, wall thermal mass release at night, and vent cooling
  const diurnalSolar = Math.max(0, Math.sin(((hour - 8.2) / 10.5) * Math.PI));
  const nightWallRelease = 12.2 - 1.9 * Math.sin(((hour - 1.5) / 24) * Math.PI * 2);
  const solarBoost = 16.8 * Math.pow(diurnalSolar, 1.15) * (0.25 + 0.75 * blanketOpen);
  const ventCooling = ventOpen * 2.4;
  const tIn = nightWallRelease + solarBoost - ventCooling;

  // Composite 580mm brick+EPS back wall stored heat (kWh, peaks at 16:00, discharges slowly overnight)
  const wallHeat = 148 + 94 * Math.sin(((hour - 10.2) / 24) * Math.PI * 2);

  // Effective solar transmittance into cultivation zone (%)
  const lightPct = sunUp ? Math.round(78 * blanketOpen * (0.65 + 0.35 * Math.cos(dayPhase * Math.PI * 0.5))) : 0;

  // Operational status label
  let statusText = '夜间覆被蓄热保温';
  let statusEn = 'NIGHT INSULATION · WALL DISCHARGING';
  if (blanketOpen > 0.05 && blanketOpen < 0.95) {
    statusText = hour < 12 ? '机械卷被开启中' : '机械卷被铺盖中';
    statusEn = hour < 12 ? 'ROLLING BLANKET UP' : 'UNROLLING BLANKET DOWN';
  } else if (ventOpen > 0.1) {
    statusText = '中午顶窗卷膜通风';
    statusEn = 'TOP RIDGE VENTILATION ACTIVE';
  } else if (blanketOpen >= 0.95 && sunUp) {
    statusText = '全日采光与后墙蓄热';
    statusEn = 'SOLAR GAIN · THERMAL STORAGE';
  }

  return {
    hour,
    sunUp,
    sunAltDeg,
    sunAzDeg,
    sunDir,
    solarWm2,
    blanketOpen,
    ventOpen,
    tOut,
    tIn,
    wallHeat,
    lightPct,
    statusText,
    statusEn,
  };
}

/** Precompute 24-hour curve samples for the console SVG chart. */
export const DAILY_CURVE = Array.from({length: 49}, (_, i) => {
  const h = i * 0.5;
  const s = evaluateGreenhouse(h);
  return {h, tIn: s.tIn, tOut: s.tOut, solarWm2: s.solarWm2, blanketOpen: s.blanketOpen, ventOpen: s.ventOpen};
});

export function formatHour(hour) {
  const h = Math.floor(((hour % 24) + 24) % 24);
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
