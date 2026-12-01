/* ============================================================
   sim.js — synthetic microgrid telemetry
   Stands in for the IoT/SCADA feed described in the SRS. Values follow
   plausible physics: solar tracks a daylight curve, wind is gusty,
   demand has morning and evening peaks, and the battery integrates the
   surplus. Swap this module for a real WebSocket/REST client and the
   rest of the UI is unchanged.
   ============================================================ */

const SIM = (() => {
  const RATED = { solar: 60, wind: 35, battery: 120 /* kWh */, inverter: 90 };

  // deterministic-ish noise so the page doesn't flicker wildly
  let seed = 20251201;
  function rnd() {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  }
  const jitter = (amp) => (rnd() - 0.5) * 2 * amp;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /* ---------------------------------------------- shape functions */

  // daylight bell, zero before 06:00 and after 18:30
  function solarShape(h) {
    if (h < 6 || h > 18.5) return 0;
    const t = (h - 6) / 12.5;
    return Math.sin(Math.PI * t) ** 1.35;
  }

  // wind blows harder at night and in the afternoon
  function windShape(h) {
    return 0.42 + 0.3 * Math.sin((h / 24) * Math.PI * 2 + 1.1) + 0.14 * Math.sin(h * 1.7);
  }

  // village demand: cooking peak at 07:00, lighting peak at 19:00
  function loadShape(h) {
    const base = 0.34;
    const morning = 0.3 * Math.exp(-((h - 7) ** 2) / 3.2);
    const evening = 0.46 * Math.exp(-((h - 19.3) ** 2) / 4.0);
    return base + morning + evening;
  }

  /* ---------------------------------------------- live state */

  const state = {
    site: { name: "Kalahandi Community Microgrid", code: "OD-KLH-04", capacity: 95 },
    mode: "grid-connected", // grid-connected | islanded
    soc: 72.4,
    clock: null,
    solar: 0, wind: 0, load: 0, grid: 0, batteryPower: 0,
    irradiance: 0, windSpeed: 0, cellTemp: 0, rotorRpm: 0,
    busVoltage: 415, frequency: 50.0, efficiency: 94.2,
    history: { labels: [], solar: [], wind: [], load: [], soc: [] },
    sparks: { solar: [], wind: [], battery: [], load: [] },
    events: [],
    nodes: [],
    tick: 0
  };

  function hourOf(d) { return d.getHours() + d.getMinutes() / 60; }

  /* ---------------------------------------------- sample one instant */

  function sample(d, noisy) {
    const h = hourOf(d);
    const n = noisy ? 1 : 0;
    const irr = clamp(solarShape(h) * 1000 + n * jitter(55), 0, 1050);
    const ws = clamp(windShape(h) * 11 + n * jitter(1.8), 0, 22);

    const solar = clamp(RATED.solar * (irr / 1000) * 0.93 + n * jitter(1.1), 0, RATED.solar);
    // turbine: cut-in 3 m/s, rated 12 m/s, cut-out 20 m/s
    let wind;
    if (ws < 3 || ws > 20) wind = 0;
    else wind = RATED.wind * Math.min(1, ((ws - 3) / 9) ** 2.1);
    wind = clamp(wind + n * jitter(0.9), 0, RATED.wind);

    const load = clamp(state.site.capacity * loadShape(h) * 0.72 + n * jitter(1.4), 4, 90);
    return { irr, ws, solar, wind, load };
  }

  /* ---------------------------------------------- build 24h history */

  function seedHistory() {
    const now = new Date();
    const H = state.history;
    H.labels = []; H.solar = []; H.wind = []; H.load = []; H.soc = [];
    let soc = 55;
    for (let i = 143; i >= 0; i--) {           // 24 h at 10-minute steps
      const d = new Date(now.getTime() - i * 10 * 60000);
      const s = sample(d, true);
      const net = s.solar + s.wind - s.load;
      soc = clamp(soc + (net * (10 / 60)) / RATED.battery * 100 * 0.94, 12, 100);
      H.labels.push(d);
      H.solar.push(s.solar);
      H.wind.push(s.wind);
      H.load.push(s.load);
      H.soc.push(soc);
    }
    // Land the seeded history on a healthy state of charge, so the demo opens
    // on a working microgrid rather than a depleted one.
    const target = 68;
    const shift = target - soc;
    for (let i = 0; i < H.soc.length; i++) H.soc[i] = clamp(H.soc[i] + shift, 14, 100);
    state.soc = target;
    state.sparks.solar = H.solar.slice(-36);
    state.sparks.wind = H.wind.slice(-36);
    state.sparks.load = H.load.slice(-36);
    state.sparks.battery = H.soc.slice(-36);
  }

  /* ---------------------------------------------- sensor nodes */

  function seedNodes() {
    state.nodes = [
      { id: "SN-01", point: "Solar array string A", source: "solar" },
      { id: "SN-02", point: "Solar array string B", source: "solar" },
      { id: "SN-03", point: "Turbine nacelle", source: "wind" },
      { id: "SN-04", point: "Battery bank DC bus", source: "battery" },
      { id: "SN-05", point: "LV distribution board", source: "load" },
      { id: "SN-06", point: "Point of common coupling", source: "grid" }
    ].map((n) => ({ ...n, v: 0, i: 0, f: 0, temp: 0, ok: true, last: new Date() }));
  }

  function refreshNodes() {
    state.nodes.forEach((n) => {
      const base = n.source === "battery" ? 48 : 415;
      n.v = +(base + jitter(base * 0.012)).toFixed(1);
      n.i = +(Math.abs(
        n.source === "solar" ? state.solar * 1.4 :
        n.source === "wind" ? state.wind * 1.4 :
        n.source === "battery" ? state.batteryPower * 20 :
        n.source === "grid" ? state.grid * 1.4 : state.load * 1.4
      ) + jitter(1.2)).toFixed(1);
      n.f = +(state.frequency + jitter(0.03)).toFixed(2);
      n.temp = +(31 + jitter(7) + (n.source === "solar" ? state.irradiance / 70 : 0)).toFixed(1);
      n.last = new Date();
    });
  }

  /* ---------------------------------------------- events */

  let eventId = 1;
  function raise(severity, message, source, detail) {
    state.events.unshift({
      id: eventId++,
      at: new Date(),
      severity,              // fault | warn | ok | info
      message, source,
      detail: detail || "",
      acknowledged: false
    });
    state.events = state.events.slice(0, 60);
  }

  function seedEvents() {
    const ago = (m) => new Date(Date.now() - m * 60000);
    const preset = [
      ["warn", "String B output 14% below expected for current irradiance", "solar", "Soiling or partial shading suspected on SN-02.", 34],
      ["ok", "Battery bank finished absorption charge at 97% state of charge", "battery", "", 96],
      ["info", "Daily performance report generated and e-mailed to operators", "system", "", 148],
      ["warn", "Turbine rotor vibration above baseline during 11 m/s gust", "wind", "Peak 4.2 mm/s against 2.8 mm/s baseline.", 212],
      ["fault", "Brief undervoltage at point of common coupling, 388 V for 2.1 s", "grid", "Microgrid held grid-connected; no island triggered.", 320],
      ["ok", "Scheduled inverter firmware check completed", "system", "", 520]
    ];
    preset.forEach(([sev, msg, src, det, m]) => {
      state.events.push({ id: eventId++, at: ago(m), severity: sev, message: msg, source: src, detail: det, acknowledged: sev === "ok" });
    });
  }

  /* ---------------------------------------------- the tick */

  function step() {
    const now = new Date();
    state.clock = now;
    state.tick++;

    const s = sample(now, true);
    state.irradiance = s.irr;
    state.windSpeed = s.ws;
    state.solar = s.solar;
    state.wind = s.wind;
    state.load = s.load;
    state.cellTemp = 28 + s.irr / 42 + jitter(1.4);
    state.rotorRpm = s.ws < 3 ? 0 : 7 + s.ws * 1.15 + jitter(0.6);

    const gen = state.solar + state.wind;
    const net = gen - state.load;

    if (state.mode === "islanded") {
      // no utility available: battery absorbs the whole imbalance
      state.grid = 0;
      state.batteryPower = -net;            // negative = discharging into the bus
    } else if (net > 0) {
      // surplus charges the battery first, the rest is exported
      const headroom = (100 - state.soc) / 100 * RATED.battery;
      const toBattery = Math.min(net, 28, headroom * 2.2);
      state.batteryPower = -toBattery;
      state.grid = -(net - toBattery);      // negative = exporting
    } else {
      // deficit drawn from the battery while it has charge, else imported
      const avail = state.soc > 22 ? Math.min(-net, 30) : 0;
      state.batteryPower = avail;
      state.grid = -net - avail;            // positive = importing
    }

    // integrate state of charge over the tick (2 s of simulated 2 min)
    const dtHours = 2 / 60;
    state.soc = clamp(state.soc - (state.batteryPower * dtHours) / RATED.battery * 100 * 0.94, 8, 100);

    state.busVoltage = 415 + jitter(2.4) - (state.mode === "islanded" ? 1.6 : 0);
    state.frequency = 50 + jitter(state.mode === "islanded" ? 0.09 : 0.035);
    state.efficiency = clamp(94.4 + jitter(0.9) - (state.irradiance > 700 ? 0.7 : 0), 88, 97.5);

    // rolling sparkline buffers
    const push = (arr, v) => { arr.push(v); if (arr.length > 36) arr.shift(); };
    push(state.sparks.solar, state.solar);
    push(state.sparks.wind, state.wind);
    push(state.sparks.load, state.load);
    push(state.sparks.battery, state.soc);

    // extend history every 5th tick
    if (state.tick % 5 === 0) {
      const H = state.history;
      H.labels.push(now); H.solar.push(state.solar); H.wind.push(state.wind);
      H.load.push(state.load); H.soc.push(state.soc);
      if (H.labels.length > 144) { H.labels.shift(); H.solar.shift(); H.wind.shift(); H.load.shift(); H.soc.shift(); }
    }

    refreshNodes();

    // occasional anomaly, so Detect Anomaly and the alert list have something to do
    if (state.tick > 6 && state.tick % 47 === 0) {
      const pool = [
        ["warn", "Inverter efficiency dipped to 91.2% under rising cell temperature", "solar", "Derating expected above 58 °C cell temperature."],
        ["warn", "Load demand within 6% of inverter rating", "load", "Consider shedding non-essential feeders."],
        ["fault", "Communication timeout on SN-03, last reading 94 s old", "wind", "Nacelle link retrying."],
        ["ok", "Battery state of charge recovered above 70%", "battery", ""]
      ];
      const p = pool[Math.floor(rnd() * pool.length)];
      raise(p[0], p[1], p[2], p[3]);
      if (typeof window !== "undefined" && window.onSimEvent) window.onSimEvent(state.events[0]);
    }
  }

  /* ---------------------------------------------- derived readings */

  function derived() {
    const gen = state.solar + state.wind;
    return {
      generation: gen,
      net: gen - state.load,
      headroom: state.site.capacity - gen,
      autonomyHours: state.load > 0 ? (state.soc / 100 * RATED.battery) / Math.max(state.load - gen, 0.6) : 99,
      todayYield: state.history.solar.reduce((a, b) => a + b, 0) / 6 + state.history.wind.reduce((a, b) => a + b, 0) / 6,
      co2Avoided: (state.history.solar.concat(state.history.wind).reduce((a, b) => a + b, 0) / 6) * 0.82
    };
  }

  function setMode(m) {
    if (m === state.mode) return;
    state.mode = m;
    raise(m === "islanded" ? "warn" : "ok",
      m === "islanded"
        ? "Microgrid islanded from the utility at the point of common coupling"
        : "Microgrid resynchronised with the utility",
      "grid",
      m === "islanded" ? "Running on local generation and storage." : "Voltage and frequency matched before closing the breaker.");
  }

  function init() {
    seedNodes();
    seedHistory();
    seedEvents();
    step();
  }

  return { RATED, state, init, step, derived, setMode, raise };
})();
