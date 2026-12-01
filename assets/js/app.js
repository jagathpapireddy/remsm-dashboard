/* ============================================================
   app.js — shell, routing and views
   ============================================================ */

const APP = {
  user: null,
  view: "overview",
  charts: {},
  reports: [],
  jobs: [],
  users: [
    { name: "Jagath Kumar", email: "jagath@remsm.in", role: "Administrator", site: "All sites", active: true },
    { name: "Dheeraj Reddy", email: "dheeraj@remsm.in", role: "Technician", site: "OD-KLH-04", active: true },
    { name: "Sai Ujwal", email: "ujwal@remsm.in", role: "Technician", site: "OD-KLH-04", active: true },
    { name: "Naresh P.", email: "naresh@remsm.in", role: "Consumer", site: "OD-KLH-04", active: true },
    { name: "Panchayat office", email: "office.klh@remsm.in", role: "Consumer", site: "OD-KLH-04", active: false }
  ]
};

const ACCESS = {
  Consumer: ["overview", "monitoring", "alerts", "reports"],
  Technician: ["overview", "monitoring", "analytics", "alerts", "maintenance", "reports"],
  Administrator: ["overview", "monitoring", "analytics", "alerts", "maintenance", "reports", "users"]
};

const TITLES = {
  overview: "Overview",
  monitoring: "Monitoring",
  analytics: "Analytics",
  alerts: "Alerts",
  maintenance: "Maintenance",
  reports: "Reports",
  users: "Users"
};

const ICONS = {
  overview: '<path d="M3 3h7v7H3zM14 3h7v4h-7zM14 10h7v11h-7zM3 13h7v8H3z"/>',
  monitoring: '<path d="M3 12h3l3-7 4 14 3-7h5"/>',
  analytics: '<path d="M4 20V9M10 20V4M16 20v-8M22 20H2"/>',
  alerts: '<path d="M12 3a6 6 0 0 0-6 6c0 5-2 6-2 6h16s-2-1-2-6a6 6 0 0 0-6-6zM10.5 20a2 2 0 0 0 3 0"/>',
  maintenance: '<path d="M14.7 6.3a4 4 0 0 1-5.4 5.4L4 17v3h3l5.3-5.3a4 4 0 0 1 5.4-5.4l-2.6 2.6-1.4-1.4 2.6-2.6z"/>',
  reports: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4"/>',
  users: '<path d="M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9.5 6.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM21 20v-2a4 4 0 0 0-3-3.9M16 6.7a3 3 0 0 1 0 5.8"/>'
};

const SRC = {
  solar:   { label: "Solar array",     v: "--solar",   t: "--solar-text" },
  wind:    { label: "Wind turbine",    v: "--wind",    t: "--wind-text" },
  battery: { label: "Battery storage", v: "--battery", t: "--battery-text" },
  grid:    { label: "Utility grid",    v: "--grid",    t: "--grid-text" },
  load:    { label: "Demand",          v: "--load",    t: "--load" }
};

const cssv = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const n1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
const hhmm = (d) => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
const ago = (d) => {
  const m = Math.round((Date.now() - d.getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return m + " min ago";
  const h = Math.floor(m / 60);
  return h < 24 ? h + " h ago" : Math.floor(h / 24) + " d ago";
};

/* ============================================================ single-line diagram */

function sldSvg() {
  const s = SIM.state;
  const bus = { y: 182, x0: 96, x1: 826 };
  const srcY = 30, srcH = 58, sinkY = 276;

  const nodes = [
    { k: "solar",   x: 212, y: srcY,  side: "src",  value: s.solar,   sub: n1(s.irradiance) + " W/m²" },
    { k: "wind",    x: 430, y: srcY,  side: "src",  value: s.wind,    sub: n1(s.windSpeed) + " m/s" },
    { k: "battery", x: 212, y: sinkY, side: "sink", value: Math.abs(s.batteryPower), sub: n1(s.soc) + "% charge" },
    { k: "load",    x: 430, y: sinkY, side: "sink", value: s.load,    sub: "village feeders" },
    { k: "grid",    x: 660, y: sinkY, side: "sink", value: Math.abs(s.grid), sub: s.mode === "islanded" ? "islanded" : (s.grid >= 0 ? "importing" : "exporting") }
  ];

  const W = 150, HH = srcH;
  let out = `<svg class="sld__canvas" viewBox="0 0 920 348" role="img" aria-label="Single-line diagram of the microgrid showing live power flow">`;

  // conductors first so node boxes sit on top
  nodes.forEach((nd) => {
    const cx = nd.x + W / 2;
    const col = cssv(SRC[nd.k].v);
    const from = nd.side === "src" ? nd.y + HH : bus.y;
    const to = nd.side === "src" ? bus.y : nd.y;
    const power = nd.value;
    const live = power > 0.4;

    // direction: sources flow toward the bus; sinks away from it.
    // A discharging battery reverses — it feeds the bus.
    let y1 = from, y2 = to;
    if (nd.k === "battery" && s.batteryPower > 0) { y1 = to; y2 = from; }
    if (nd.k === "grid" && s.grid < 0) { y1 = from; y2 = to; }
    else if (nd.k === "grid" && s.grid >= 0) { y1 = to; y2 = from; }

    out += `<line x1="${cx}" y1="${from}" x2="${cx}" y2="${to}" stroke="${cssv("--rule")}" stroke-width="3"/>`;
    if (live) {
      const dur = Math.max(0.5, 2.6 - Math.min(2, power / 26));
      out += `<line class="flow" x1="${cx}" y1="${y1}" x2="${cx}" y2="${y2}" stroke="${col}" stroke-width="3" stroke-linecap="round" style="animation-duration:${dur}s"/>`;
    }
    // junction dot on the bus
    out += `<circle cx="${cx}" cy="${bus.y}" r="4" fill="${live ? col : cssv("--rule")}"/>`;

    // conductor reading
    const ly = nd.side === "src" ? bus.y - 26 : bus.y + 32;
    out += `<text x="${cx + 12}" y="${ly}" fill="${live ? cssv(SRC[nd.k].t) : cssv("--ink-faint")}" font-family="IBM Plex Mono, monospace" font-size="13">${n1(power)} kW</text>`;
  });

  // busbar — the heavy horizontal conductor everything taps off
  out += `<line x1="${bus.x0}" y1="${bus.y}" x2="${bus.x1}" y2="${bus.y}" stroke="${cssv("--ink-faint")}" stroke-width="5" stroke-linecap="round"/>`;
  out += `<text x="${bus.x0}" y="${bus.y - 14}" fill="${cssv("--ink-dim")}" font-family="Archivo, sans-serif" font-size="12.5">415 V bus</text>`;
  out += `<text x="${bus.x1}" y="${bus.y - 14}" text-anchor="end" fill="${cssv("--ink-dim")}" font-family="IBM Plex Mono, monospace" font-size="12.5">${n1(s.busVoltage)} V · ${s.frequency.toFixed(2)} Hz</text>`;

  // node boxes
  nodes.forEach((nd) => {
    const col = cssv(SRC[nd.k].v);
    const tcol = cssv(SRC[nd.k].t);
    const live = nd.value > 0.4;
    out += `<g>
      <rect x="${nd.x}" y="${nd.y}" width="${W}" height="${HH}" rx="3"
            fill="${cssv("--panel")}" stroke="${live ? col : cssv("--rule")}" stroke-width="1.5"/>
      <rect x="${nd.x}" y="${nd.y}" width="3" height="${HH}" fill="${live ? col : cssv("--rule")}"/>
      <text x="${nd.x + 14}" y="${nd.y + 23}" fill="${cssv("--ink")}" font-family="Archivo, sans-serif" font-size="13.5" font-weight="600">${SRC[nd.k].label}</text>
      <text x="${nd.x + 14}" y="${nd.y + 43}" fill="${live ? tcol : cssv("--ink-faint")}" font-family="IBM Plex Mono, monospace" font-size="12.5">${esc(nd.sub)}</text>
    </g>`;
  });

  out += `</svg>`;
  return out;
}

/* ============================================================ login-side diagram */

function loginSld() {
  const c = (n) => cssv(n);
  return `<svg viewBox="0 0 460 200" role="img" aria-label="Schematic of a microgrid: solar and wind feeding a bus that serves storage, village load and the utility grid">
    <line x1="40" y1="100" x2="420" y2="100" stroke="${c("--ink-faint")}" stroke-width="4" stroke-linecap="round"/>
    ${[[110, "--solar"], [210, "--wind"]].map(([x, v]) => `
      <line x1="${x}" y1="46" x2="${x}" y2="100" stroke="${c("--rule")}" stroke-width="2.5"/>
      <line class="flow" x1="${x}" y1="46" x2="${x}" y2="100" stroke="${c(v)}" stroke-width="2.5" stroke-linecap="round" style="animation-duration:1.8s"/>
      <circle cx="${x}" cy="100" r="3.5" fill="${c(v)}"/>
      <rect x="${x - 46}" y="22" width="92" height="26" rx="3" fill="${c("--panel")}" stroke="${c(v)}" stroke-width="1.2"/>`).join("")}
    <text x="110" y="39" text-anchor="middle" fill="${c("--ink")}" font-family="Archivo,sans-serif" font-size="11.5">Solar</text>
    <text x="210" y="39" text-anchor="middle" fill="${c("--ink")}" font-family="Archivo,sans-serif" font-size="11.5">Wind</text>
    ${[[110, "--battery", "Storage"], [230, "--load", "Village"], [350, "--grid", "Grid"]].map(([x, v, lbl]) => `
      <line x1="${x}" y1="100" x2="${x}" y2="152" stroke="${c("--rule")}" stroke-width="2.5"/>
      <line class="flow" x1="${x}" y1="100" x2="${x}" y2="152" stroke="${c(v)}" stroke-width="2.5" stroke-linecap="round" style="animation-duration:2.4s"/>
      <circle cx="${x}" cy="100" r="3.5" fill="${c(v)}"/>
      <rect x="${x - 46}" y="152" width="92" height="26" rx="3" fill="${c("--panel")}" stroke="${c(v)}" stroke-width="1.2"/>
      <text x="${x}" y="169" text-anchor="middle" fill="${c("--ink")}" font-family="Archivo,sans-serif" font-size="11.5">${lbl}</text>`).join("")}
  </svg>`;
}

/* ============================================================ shared fragments */

function readingsStrip() {
  const s = SIM.state, d = SIM.derived();
  const items = [
    { k: "solar", label: "Solar output", value: s.solar, unit: "kW", foot: n1(s.irradiance) + " W/m² irradiance", spark: s.sparks.solar },
    { k: "wind", label: "Wind output", value: s.wind, unit: "kW", foot: n1(s.windSpeed) + " m/s at hub", spark: s.sparks.wind },
    { k: "load", label: "Village demand", value: s.load, unit: "kW", foot: n1(d.headroom) + " kW headroom", spark: s.sparks.load },
    { k: "battery", label: "Battery charge", value: s.soc, unit: "%", foot: s.batteryPower > 0 ? "discharging " + n1(s.batteryPower) + " kW" : "charging " + n1(-s.batteryPower) + " kW", spark: s.sparks.battery }
  ];
  return `<div class="strip">${items.map((it) => `
    <div class="reading">
      <div class="reading__label"><span class="reading__swatch" style="background:var(${SRC[it.k].v})"></span>${it.label}</div>
      <div class="reading__value" data-reading="${it.k}">${n1(it.value)}<span class="reading__unit">${it.unit}</span></div>
      <div class="reading__foot" data-foot="${it.k}">${esc(it.foot)}</div>
      <canvas data-spark="${it.k}"></canvas>
    </div>`).join("")}</div>`;
}

function legend(items) {
  return `<div class="legend">${items.map((i) =>
    `<span class="legend__item"><span class="legend__key" style="background:var(${i.v});${i.dash ? "height:2px;background:repeating-linear-gradient(90deg,var(" + i.v + ") 0 4px,transparent 4px 7px)" : ""}"></span>${esc(i.label)}</span>`).join("")}</div>`;
}

function eventRow(e) {
  return `<div class="event event--${e.severity}">
    <div class="event__bar"></div>
    <div>
      <div class="event__msg">${esc(e.message)}</div>
      <div class="event__meta">${esc(SRC[e.source] ? SRC[e.source].label : "System")}${e.detail ? " — " + esc(e.detail) : ""}</div>
    </div>
    <div class="event__time">${hhmm(e.at)}</div>
  </div>`;
}

/* ============================================================ views */

const VIEWS = {

  /* ------------------------------------------------ overview */
  overview() {
    const s = SIM.state, d = SIM.derived();
    return `
      <section class="sld">
        <div class="sld__head">
          <h2>Power flow</h2>
          <span class="sub">Live single-line diagram — current moves in the direction of real power</span>
        </div>
        <div id="sld-mount">${sldSvg()}</div>
      </section>

      ${readingsStrip()}

      <div class="cols cols--7-5">
        <section class="panel">
          <div class="panel__head">
            <h2>Generation against demand</h2>
            <span class="sub">last 24 hours</span>
            <div class="panel__tools"><button class="btn btn--ghost btn--sm" data-act="export-chart">Download CSV</button></div>
          </div>
          <div class="panel__body"><div class="chart-wrap"><canvas id="c-gen"></canvas></div></div>
          ${legend([
            { label: "Solar", v: "--solar" },
            { label: "Wind", v: "--wind" },
            { label: "Demand", v: "--load", dash: true }
          ])}
        </section>

        <section class="panel">
          <div class="panel__head"><h2>Where today's energy came from</h2></div>
          <div class="panel__body">
            <div class="chart-wrap"><canvas id="c-mix"></canvas></div>
            ${legend([
              { label: "Solar", v: "--solar" },
              { label: "Wind", v: "--wind" },
              { label: "Imported", v: "--grid" }
            ]).replace('class="legend"', 'class="legend" style="padding:10px 0 0"')}
            <dl class="kv" style="margin-top:14px">
              <dt>Renewable share</dt><dd>${n1(100 - Math.min(40, Math.abs(s.grid)))}%</dd>
              <dt>CO₂ avoided today</dt><dd>${n1(d.co2Avoided)} kg</dd>
              <dt>Runs without the grid for</dt><dd>${d.autonomyHours > 24 ? "24+" : n1(d.autonomyHours)} h</dd>
            </dl>
          </div>
        </section>
      </div>

      <div class="cols cols--7-5">
        <section class="panel">
          <div class="panel__head"><h2>Recent events</h2>
            <div class="panel__tools"><button class="btn btn--ghost btn--sm" data-go="alerts">Open alerts</button></div>
          </div>
          <div class="events">${s.events.slice(0, 5).map(eventRow).join("")}</div>
        </section>

        <section class="panel">
          <div class="panel__head"><h2>Battery bank</h2><span class="sub">${SIM.RATED.battery} kWh</span></div>
          <div class="panel__body">
            <div class="gauge-wrap"><canvas id="c-soc" width="260" height="150"></canvas></div>
            <dl class="kv" style="margin-top:6px">
              <dt>${s.batteryPower > 0 ? "Discharging at" : "Charging at"}</dt><dd>${n1(Math.abs(s.batteryPower))} kW</dd>
              <dt>Usable energy stored</dt><dd>${n1((s.soc / 100) * SIM.RATED.battery)} kWh</dd>
              <dt>Bus voltage</dt><dd>${n1(s.busVoltage)} V</dd>
            </dl>
          </div>
        </section>
      </div>`;
  },

  /* ------------------------------------------------ monitoring */
  monitoring() {
    const s = SIM.state;
    const cards = [
      {
        k: "solar", name: "Solar array", tag: "24 × 250 Wp — strings A and B",
        kw: s.solar, rated: SIM.RATED.solar,
        state: s.solar > 0.5 ? "ok" : "idle",
        metrics: [["Irradiance", n1(s.irradiance) + " W/m²"], ["Cell temp", n1(s.cellTemp) + " °C"], ["Yield today", n1(s.history.solar.reduce((a, b) => a + b, 0) / 6) + " kWh"]]
      },
      {
        k: "wind", name: "Wind turbine", tag: "35 kW horizontal axis",
        kw: s.wind, rated: SIM.RATED.wind,
        state: s.windSpeed < 3 ? "idle" : "ok",
        metrics: [["Wind speed", n1(s.windSpeed) + " m/s"], ["Rotor", n1(s.rotorRpm) + " rpm"], ["Yield today", n1(s.history.wind.reduce((a, b) => a + b, 0) / 6) + " kWh"]]
      },
      {
        k: "battery", name: "Battery storage", tag: "LFP 120 kWh",
        kw: Math.abs(s.batteryPower), rated: 30,
        state: s.soc < 25 ? "warn" : "ok",
        metrics: [["State of charge", n1(s.soc) + " %"], ["Direction", s.batteryPower > 0 ? "Discharging" : "Charging"], ["Stored", n1((s.soc / 100) * SIM.RATED.battery) + " kWh"]]
      }
    ];

    return `
      <div class="cols cols--3">
        ${cards.map((c) => `
        <article class="source">
          <div class="source__top">
            <div class="source__icon" style="background:var(${SRC[c.k].v}22);border:1px solid var(${SRC[c.k].v})">
              <span style="width:12px;height:12px;border-radius:2px;background:var(${SRC[c.k].v})"></span>
            </div>
            <div>
              <div class="source__name">${c.name}</div>
              <div class="source__tag">${esc(c.tag)}</div>
            </div>
            <span class="source__state source__state--${c.state === "idle" ? "" : c.state}">${c.state === "idle" ? "Standby" : c.state === "warn" ? "Check" : "Running"}</span>
          </div>
          <div class="source__output">
            <span class="source__kw" style="color:var(${SRC[c.k].t})">${n1(c.kw)}</span>
            <span class="source__of">kW of ${c.rated} kW</span>
          </div>
          <div class="source__spark"><canvas data-spark2="${c.k}"></canvas></div>
          <div class="source__metrics">
            ${c.metrics.map(([k, v]) => `<div class="metric"><div class="metric__k">${esc(k)}</div><div class="metric__v">${esc(v)}</div></div>`).join("")}
          </div>
        </article>`).join("")}
      </div>

      <section class="panel">
        <div class="panel__head">
          <h2>Sensor nodes</h2>
          <span class="sub">${s.nodes.length} nodes reporting</span>
          <div class="panel__tools"><span class="pill pill--ok">All online</span></div>
        </div>
        <div class="panel__body panel__body--flush">
          <table class="table">
            <thead><tr><th>Node</th><th>Measurement point</th><th class="r">Voltage</th><th class="r">Current</th><th class="r">Frequency</th><th class="r">Temp</th><th>Last reading</th></tr></thead>
            <tbody id="node-rows">${s.nodes.map(nodeRow).join("")}</tbody>
          </table>
        </div>
      </section>`;
  },

  /* ------------------------------------------------ analytics */
  analytics() {
    const s = SIM.state;
    const anomalies = s.events.filter((e) => e.severity === "fault" || e.severity === "warn").slice(0, 6);
    return `
      <div class="cols cols--8-4">
        <section class="panel">
          <div class="panel__head"><h2>Conversion efficiency</h2><span class="sub">inverter and balance of system, last 24 hours</span></div>
          <div class="panel__body"><div class="chart-wrap"><canvas id="c-eff"></canvas></div></div>
        </section>
        <section class="panel">
          <div class="panel__head"><h2>Right now</h2></div>
          <div class="panel__body">
            <dl class="kv">
              <dt>Efficiency</dt><dd>${n1(s.efficiency)} %</dd>
              <dt>Bus voltage</dt><dd>${n1(s.busVoltage)} V</dd>
              <dt>Frequency</dt><dd>${s.frequency.toFixed(2)} Hz</dd>
              <dt>Net balance</dt><dd>${n1(SIM.derived().net)} kW</dd>
            </dl>
            <p class="hint">Analysis runs on every acquisition cycle. A reading outside its configured band raises an anomaly, which is what triggers alerting and maintenance prediction.</p>
          </div>
        </section>
      </div>

      <div class="cols cols--2">
        <section class="panel">
          <div class="panel__head"><h2>Energy by source</h2><span class="sub">today, kWh</span></div>
          <div class="panel__body"><div class="chart-wrap"><canvas id="c-bars"></canvas></div></div>
        </section>
        <section class="panel">
          <div class="panel__head"><h2>Detected anomalies</h2>
            <div class="panel__tools"><span class="pill ${anomalies.length ? "pill--warn" : "pill--ok"}">${anomalies.length} open</span></div>
          </div>
          <div class="events">${anomalies.length ? anomalies.map(eventRow).join("") : '<div class="table__empty">Nothing outside threshold. Readings are within their configured bands.</div>'}</div>
        </section>
      </div>`;
  },

  /* ------------------------------------------------ alerts */
  alerts() {
    const s = SIM.state;
    return `
      <section class="panel">
        <div class="panel__head">
          <h2>Alerts</h2>
          <span class="sub">${s.events.filter((e) => !e.acknowledged).length} unacknowledged</span>
          <div class="panel__tools">
            <select class="select" id="sev-filter">
              <option value="">Every severity</option>
              <option value="fault">Faults</option>
              <option value="warn">Warnings</option>
              <option value="ok">Resolved</option>
            </select>
            <button class="btn btn--ghost btn--sm" data-act="ack-all">Acknowledge all</button>
          </div>
        </div>
        <div class="panel__body panel__body--flush">
          <table class="table">
            <thead><tr><th>Severity</th><th>Event</th><th>Source</th><th>Raised</th><th></th></tr></thead>
            <tbody id="alert-rows">${alertRows("")}</tbody>
          </table>
        </div>
      </section>`;
  },

  /* ------------------------------------------------ maintenance */
  maintenance() {
    const preds = [
      { asset: "Solar string B", issue: "Output drift consistent with soiling", window: "within 9 days", conf: 86, sev: "warn" },
      { asset: "Turbine bearing", issue: "Vibration trending above baseline", window: "within 5 weeks", conf: 71, sev: "warn" },
      { asset: "Battery module 4", issue: "Cell imbalance widening on charge", window: "within 3 months", conf: 58, sev: "info" },
      { asset: "Inverter fan", issue: "Running hours past service interval", window: "overdue", conf: 94, sev: "fault" }
    ];
    return `
      <div class="cols cols--8-4">
        <section class="panel">
          <div class="panel__head"><h2>Predicted failures</h2><span class="sub">from historical logs and current trend</span></div>
          <div class="panel__body panel__body--flush">
            <table class="table">
              <thead><tr><th>Asset</th><th>What the data shows</th><th>Expected</th><th class="r">Confidence</th><th></th></tr></thead>
              <tbody>${preds.map((p, i) => `
                <tr>
                  <td>${esc(p.asset)}</td>
                  <td>${esc(p.issue)}</td>
                  <td><span class="pill pill--${p.sev}">${esc(p.window)}</span></td>
                  <td class="r">${p.conf}%</td>
                  <td><button class="btn btn--ghost btn--sm" data-act="schedule" data-i="${i}" data-asset="${esc(p.asset)}">Schedule</button></td>
                </tr>`).join("")}
              </tbody>
            </table>
          </div>
        </section>
        <section class="panel">
          <div class="panel__head"><h2>Scheduled work</h2></div>
          <div class="panel__body panel__body--flush">
            <div id="jobs">${jobsHtml()}</div>
          </div>
        </section>
      </div>`;
  },

  /* ------------------------------------------------ reports */
  reports() {
    return `
      <div class="cols cols--8-4">
        <section class="panel">
          <div class="panel__head"><h2>Generated reports</h2></div>
          <div class="panel__body panel__body--flush">
            <table class="table">
              <thead><tr><th>Report</th><th>Period</th><th>Generated</th><th class="r">Yield</th><th></th></tr></thead>
              <tbody id="report-rows">${reportRows()}</tbody>
            </table>
          </div>
        </section>
        <section class="panel">
          <div class="panel__head"><h2>Generate a report</h2></div>
          <div class="panel__body">
            <div class="field" style="margin-top:0">
              <label for="rep-period">Period</label>
              <select class="select" id="rep-period" style="width:100%">
                <option value="Daily">Daily</option>
                <option value="Monthly">Monthly</option>
                <option value="Yearly">Yearly</option>
              </select>
            </div>
            <button class="btn btn--primary" data-act="gen-report">Generate report</button>
            <p class="hint">The report opens on screen as a document. Print it, save it as a PDF from the print dialog, or export the figures as CSV from the list.</p>
          </div>
        </section>
      </div>`;
  },

  /* ------------------------------------------------ users */
  users() {
    return `
      <section class="panel">
        <div class="panel__head">
          <h2>User accounts</h2>
          <span class="sub">${APP.users.length} accounts on this site</span>
          <div class="panel__tools"><button class="btn btn--ghost btn--sm" data-act="add-user">Add user</button></div>
        </div>
        <div class="panel__body panel__body--flush">
          <table class="table">
            <thead><tr><th>Name</th><th>E-mail</th><th>Role</th><th>Site</th><th>Status</th><th></th></tr></thead>
            <tbody id="user-rows">${userRows()}</tbody>
          </table>
        </div>
      </section>
      <section class="panel">
        <div class="panel__head"><h2>What each role can reach</h2></div>
        <div class="panel__body panel__body--flush">
          <table class="table">
            <thead><tr><th>Role</th><th>Views</th></tr></thead>
            <tbody>
              ${Object.entries(ACCESS).map(([r, v]) => `<tr><td>${r}</td><td>${v.map((x) => TITLES[x]).join(", ")}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>
      </section>`;
  }
};

/* ============================================================ row builders */

function nodeRow(n) {
  return `<tr>
    <td><span style="color:var(${SRC[n.source].t})">${n.id}</span></td>
    <td>${esc(n.point)}</td>
    <td class="r">${n1(n.v)} V</td>
    <td class="r">${n1(n.i)} A</td>
    <td class="r">${n.f.toFixed(2)} Hz</td>
    <td class="r">${n1(n.temp)} °C</td>
    <td>${hhmm(n.last)}</td>
  </tr>`;
}

function alertRows(filter) {
  const rows = SIM.state.events.filter((e) => !filter || e.severity === filter);
  if (!rows.length) return `<tr><td colspan="5" class="table__empty">No alerts match that filter.</td></tr>`;
  return rows.map((e) => `<tr>
    <td><span class="pill pill--${e.severity === "info" ? "info" : e.severity}">${e.severity === "ok" ? "Resolved" : e.severity === "warn" ? "Warning" : e.severity === "fault" ? "Fault" : "Info"}</span></td>
    <td>${esc(e.message)}${e.detail ? `<div class="event__meta">${esc(e.detail)}</div>` : ""}</td>
    <td>${esc(SRC[e.source] ? SRC[e.source].label : "System")}</td>
    <td>${ago(e.at)}</td>
    <td class="r">${e.acknowledged ? '<span class="pill pill--ok">Acknowledged</span>' : `<button class="btn btn--ghost btn--sm" data-act="ack" data-id="${e.id}">Acknowledge</button>`}</td>
  </tr>`).join("");
}

function reportRows() {
  if (!APP.reports.length) return `<tr><td colspan="5" class="table__empty">No reports yet. Generate one to see it here.</td></tr>`;
  return APP.reports.map((r, i) => `<tr>
    <td><button class="btn btn--ghost btn--sm" data-act="open-report" data-i="${i}" style="padding:0;border:0;background:none;text-decoration:underline;text-underline-offset:3px">${esc(r.name)}</button>
        <div class="event__meta">${esc(r.id)}</div></td>
    <td>${esc(r.period)}</td>
    <td>${ago(r.at)}</td>
    <td class="r">${n1(r.yield)} kWh</td>
    <td class="r"><button class="btn btn--ghost btn--sm" data-act="open-report" data-i="${i}">Open</button>
        <button class="btn btn--ghost btn--sm" data-act="export-report" data-i="${i}">CSV</button></td>
  </tr>`).join("");
}

function jobsHtml() {
  if (!APP.jobs.length) return `<div class="table__empty">Nothing scheduled. Pick a predicted failure and schedule the work.</div>`;
  return APP.jobs.map((j) => `<div class="event event--${j.sev}">
    <div class="event__bar"></div>
    <div><div class="event__msg">${esc(j.asset)}</div><div class="event__meta">${esc(j.when)} — assigned to ${esc(j.who)}</div></div>
    <div class="event__time">${hhmm(j.at)}</div>
  </div>`).join("");
}

function userRows() {
  return APP.users.map((u, i) => `<tr>
    <td>${esc(u.name)}</td>
    <td style="color:var(--ink-dim)">${esc(u.email)}</td>
    <td>${esc(u.role)}</td>
    <td>${esc(u.site)}</td>
    <td><span class="pill ${u.active ? "pill--ok" : ""}">${u.active ? "Active" : "Suspended"}</span></td>
    <td class="r"><button class="btn btn--ghost btn--sm" data-act="toggle-user" data-i="${i}">${u.active ? "Suspend" : "Restore"}</button></td>
  </tr>`).join("");
}

/* ============================================================ chart painting */

function paintCharts() {
  const s = SIM.state;
  const H = s.history;

  const gen = $("#c-gen");
  if (gen) CHART.areaStack(gen, {
    labels: H.labels,
    stack: [
      { name: "Solar", color: cssv("--solar"), values: H.solar },
      { name: "Wind", color: cssv("--wind"), values: H.wind }
    ],
    line: { name: "Demand", color: cssv("--load"), values: H.load },
    unit: "kW", height: 250
  });

  const mix = $("#c-mix");
  if (mix) {
    const sol = H.solar.reduce((a, b) => a + b, 0) / 6;
    const win = H.wind.reduce((a, b) => a + b, 0) / 6;
    const imp = Math.max(4, Math.abs(s.grid) * 3);
    CHART.donut(mix, [
      { value: sol, color: cssv("--solar") },
      { value: win, color: cssv("--wind") },
      { value: imp, color: cssv("--grid") }
    ], { centerValue: Math.round(sol + win + imp) + "", centerLabel: "kWh today", height: 186 });
  }

  const soc = $("#c-soc");
  if (soc) CHART.gauge(soc, s.soc, cssv("--battery"), "state of charge");

  const eff = $("#c-eff");
  if (eff) {
    const vals = H.solar.map((v, i) => {
      const g = v + H.wind[i];
      return 88 + Math.min(8, g / 7) + Math.sin(i / 9) * 0.8;
    });
    CHART.areaStack(eff, {
      labels: H.labels,
      stack: [{ name: "Efficiency", color: cssv("--wind"), values: vals }],
      unit: "%", height: 230, yMin: 80, yMax: 100
    });
  }

  const bars = $("#c-bars");
  if (bars) CHART.bars(bars, [
    { label: "Solar", value: H.solar.reduce((a, b) => a + b, 0) / 6, color: cssv("--solar") },
    { label: "Wind", value: H.wind.reduce((a, b) => a + b, 0) / 6, color: cssv("--wind") },
    { label: "Discharged", value: 38 + s.soc / 6, color: cssv("--battery") },
    { label: "Imported", value: Math.max(6, Math.abs(s.grid) * 3), color: cssv("--grid") }
  ], { unit: "kWh", seriesName: "Energy", height: 212 });

  $$("[data-spark]").forEach((cv) => CHART.sparkline(cv, s.sparks[cv.dataset.spark] || [], cssv(SRC[cv.dataset.spark].v), 30));
  $$("[data-spark2]").forEach((cv) => CHART.sparkline(cv, s.sparks[cv.dataset.spark2] || [], cssv(SRC[cv.dataset.spark2].v), 44));
}

/* ============================================================ live refresh */

function refreshLive() {
  const s = SIM.state, d = SIM.derived();

  const mount = $("#sld-mount");
  if (mount) mount.innerHTML = sldSvg();

  const vals = { solar: s.solar, wind: s.wind, load: s.load, battery: s.soc };
  const units = { solar: "kW", wind: "kW", load: "kW", battery: "%" };
  Object.entries(vals).forEach(([k, v]) => {
    const el = $(`[data-reading="${k}"]`);
    if (el) el.innerHTML = `${n1(v)}<span class="reading__unit">${units[k]}</span>`;
  });
  const foots = {
    solar: n1(s.irradiance) + " W/m² irradiance",
    wind: n1(s.windSpeed) + " m/s at hub",
    load: n1(d.headroom) + " kW headroom",
    battery: s.batteryPower > 0 ? "discharging " + n1(s.batteryPower) + " kW" : "charging " + n1(-s.batteryPower) + " kW"
  };
  Object.entries(foots).forEach(([k, t]) => {
    const el = $(`[data-foot="${k}"]`);
    if (el) el.textContent = t;
  });

  const nodeBody = $("#node-rows");
  if (nodeBody) nodeBody.innerHTML = s.nodes.map(nodeRow).join("");

  const clock = $("#clock");
  if (clock) clock.textContent = s.clock.toLocaleTimeString("en-IN", { hour12: false });

  const st = $("#mode-status");
  if (st) {
    st.className = "status" + (s.mode === "islanded" ? " status--islanded" : "");
    st.innerHTML = `<span class="status__led"></span>${s.mode === "islanded" ? "Islanded" : "Grid-connected"}`;
  }

  const badge = $('[data-nav="alerts"] .nav__count');
  const open = s.events.filter((e) => !e.acknowledged).length;
  if (badge) { badge.textContent = open; badge.style.display = open ? "" : "none"; }

  $$("[data-spark]").forEach((cv) => CHART.sparkline(cv, s.sparks[cv.dataset.spark] || [], cssv(SRC[cv.dataset.spark].v), 30));
  $$("[data-spark2]").forEach((cv) => CHART.sparkline(cv, s.sparks[cv.dataset.spark2] || [], cssv(SRC[cv.dataset.spark2].v), 44));
}

/* ============================================================ shell */

function renderNav() {
  const allowed = ACCESS[APP.user.role];
  const open = SIM.state.events.filter((e) => !e.acknowledged).length;
  $("#nav").innerHTML = allowed.map((v) => `
    <button class="nav__item" data-nav="${v}" ${v === APP.view ? 'aria-current="page"' : ""}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[v]}</svg>
      ${TITLES[v]}
      ${v === "alerts" ? `<span class="nav__count" ${open ? "" : 'style="display:none"'}>${open}</span>` : ""}
    </button>`).join("");
}

function go(view) {
  if (!ACCESS[APP.user.role].includes(view)) return;
  APP.view = view;
  renderNav();
  $("#view-title").textContent = TITLES[view];
  const v = $("#view");
  v.innerHTML = VIEWS[view]();
  paintCharts();
  v.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

function toast(msg, kind) {
  const t = document.createElement("div");
  t.className = "toast" + (kind === "warn" ? " toast--warn" : "");
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3600);
}

// A page served inside a frame cannot start a download, so fall back to the
// clipboard and tell the user which one happened.
const framed = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();

function deliver(name, text, label) {
  if (framed) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => toast(label + " copied to your clipboard. Downloads are blocked in this preview."))
        .catch(() => toast("Could not reach the clipboard in this preview.", "warn"));
    } else {
      toast("Downloads and the clipboard are both blocked in this preview.", "warn");
    }
    return;
  }
  const blob = new Blob([text], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
  toast(label + " downloaded.");
}

/* ============================================================ events */

function wire() {
  document.addEventListener("click", (e) => {
    const nav = e.target.closest("[data-nav]");
    if (nav) return go(nav.dataset.nav);

    const goBtn = e.target.closest("[data-go]");
    if (goBtn) return go(goBtn.dataset.go);

    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;

    if (act === "ack") {
      const ev = SIM.state.events.find((x) => x.id === +b.dataset.id);
      if (ev) ev.acknowledged = true;
      $("#alert-rows").innerHTML = alertRows($("#sev-filter").value);
      refreshLive();
      toast("Alert acknowledged.");
    }

    if (act === "ack-all") {
      SIM.state.events.forEach((x) => (x.acknowledged = true));
      $("#alert-rows").innerHTML = alertRows($("#sev-filter").value);
      refreshLive();
      toast("All alerts acknowledged.");
    }

    if (act === "gen-report") {
      const period = $("#rep-period").value;
      const r = REPORT.compute(period);
      const d = new Date();
      const seq = String(APP.reports.length + 1).padStart(3, "0");
      const id = `RPT-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}-${seq}`;
      const rec = {
        id,
        name: `${period} performance report`,
        period,
        at: d,
        by: APP.user.name,
        role: APP.user.role,
        yield: r.genKWh
      };
      APP.reports.unshift(rec);
      $("#report-rows").innerHTML = reportRows();
      REPORT.open(rec);
    }

    if (act === "open-report") REPORT.open(APP.reports[+b.dataset.i]);

    if (act === "close-sheet") REPORT.close();

    if (act === "print-report") window.print();

    if (act === "copy-report") {
      const rec = APP.reports[0];
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(REPORT.asText(rec))
          .then(() => toast("Report copied to your clipboard."))
          .catch(() => toast("Could not reach the clipboard in this preview.", "warn"));
      } else {
        toast("The clipboard is blocked in this preview.", "warn");
      }
    }

    if (act === "export-report") {
      const r = APP.reports[+b.dataset.i];
      deliver(`remsm-${r.period.toLowerCase()}-report.csv`, REPORT.asCsv(r), `${r.period} report`);
    }

    if (act === "export-chart") {
      const H = SIM.state.history;
      const rows = ["timestamp,solar_kw,wind_kw,demand_kw,soc_pct"]
        .concat(H.labels.map((d, i) => [d.toISOString(), n1(H.solar[i]), n1(H.wind[i]), n1(H.load[i]), n1(H.soc[i])].join(",")));
      deliver("remsm-24h.csv", rows.join("\n"), "24 hours of readings");
    }

    if (act === "schedule") {
      const asset = b.dataset.asset;
      APP.jobs.unshift({ asset, when: "Next site visit, Friday 09:00", who: APP.user.name, at: new Date(), sev: "warn" });
      $("#jobs").innerHTML = jobsHtml();
      b.textContent = "Scheduled";
      b.disabled = true;
      toast(`${asset} added to the work list.`);
    }

    if (act === "toggle-user") {
      const u = APP.users[+b.dataset.i];
      u.active = !u.active;
      $("#user-rows").innerHTML = userRows();
      toast(`${u.name} ${u.active ? "restored" : "suspended"}.`);
    }

    if (act === "add-user") {
      if ($("#new-user-row")) { $("#new-user-name").focus(); return; }
      const tr = document.createElement("tr");
      tr.id = "new-user-row";
      tr.innerHTML = `
        <td><input class="input" id="new-user-name" placeholder="Full name" style="padding:6px 9px;font-size:13.5px"></td>
        <td colspan="3" style="color:var(--ink-faint)">An e-mail is generated from the name</td>
        <td><select class="select" id="new-user-role"><option>Consumer</option><option>Technician</option><option>Administrator</option></select></td>
        <td class="r"><button class="btn btn--ghost btn--sm" data-act="save-user">Save</button></td>`;
      $("#user-rows").appendChild(tr);
      $("#new-user-name").focus();
    }

    if (act === "save-user") {
      const name = $("#new-user-name").value.trim();
      if (!name) { $("#new-user-name").focus(); return; }
      const role = $("#new-user-role").value;
      APP.users.push({ name, email: name.toLowerCase().replace(/\s+/g, ".") + "@remsm.in", role, site: SIM.state.site.code, active: true });
      $("#user-rows").innerHTML = userRows();
      toast(`${name} added as a ${role}.`);
    }

    if (act === "island") {
      SIM.setMode(SIM.state.mode === "islanded" ? "grid-connected" : "islanded");
      refreshLive();
      b.textContent = SIM.state.mode === "islanded" ? "Resynchronise" : "Island microgrid";
      toast(SIM.state.mode === "islanded"
        ? "Microgrid islanded. Running on local generation and storage."
        : "Resynchronised with the utility.", SIM.state.mode === "islanded" ? "warn" : "");
    }

    if (act === "signout") {
      sessionStorage.removeItem("remsm.user");
      location.href = "index.html";
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target.id === "sev-filter") $("#alert-rows").innerHTML = alertRows(e.target.value);
  });

  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { paintCharts(); REPORT.paintChart(); }, 160); });

  window.onSimEvent = (ev) => {
    if (APP.view === "alerts") $("#alert-rows").innerHTML = alertRows($("#sev-filter").value);
    toast(ev.message, ev.severity === "ok" ? "" : "warn");
  };
}

/* ============================================================ boot */

function boot() {
  // app.js is also loaded by the sign-in page, which only needs loginSld().
  if (!document.getElementById("nav")) return;

  const raw = sessionStorage.getItem("remsm.user");
  if (!raw) { location.href = "index.html"; return; }
  APP.user = JSON.parse(raw);

  SIM.init();

  $("#site-name").textContent = SIM.state.site.name;
  $("#site-code").textContent = SIM.state.site.code + " · " + SIM.state.site.capacity + " kW";
  $("#who-name").textContent = APP.user.name;
  $("#who-role").textContent = APP.user.role;
  $("#who-dot").textContent = APP.user.name.slice(0, 1).toUpperCase();

  if (APP.user.role !== "Consumer") {
    $("#mode-toggle").hidden = false;
  }

  renderNav();
  go("overview");
  wire();
  refreshLive();

  setInterval(() => { SIM.step(); refreshLive(); }, 2000);
  setInterval(paintCharts, 30000);
}

document.addEventListener("DOMContentLoaded", boot);
