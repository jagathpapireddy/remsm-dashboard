/* ============================================================
   charts.js — small canvas chart set, no dependencies.
   Marks follow one spec throughout: 2px lines, recessive grid,
   a 2px surface gap between stacked fills, >=8px hover markers,
   and a crosshair tooltip on every time series.
   ============================================================ */

const CHART = (() => {
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  // A chart normally paints against the dark application surface. Pass
  // cfg.theme to paint it against another one, such as the report's paper.
  let T = null;
  const INK = () => (T && T.ink) || css("--ink");
  const DIM = () => (T && T.dim) || css("--ink-dim");
  const FAINT = () => (T && T.faint) || css("--ink-faint");
  const RULE = () => (T && T.rule) || css("--rule-soft");
  const SURFACE = () => (T && T.surface) || css("--panel");

  const MONO = '12px "IBM Plex Mono", Consolas, monospace';
  const SANS = '12px Archivo, Arial, sans-serif';

  /* ---------------------------------------------- canvas setup */

  function fit(cv, cssHeight) {
    const parent = cv.parentElement;
    const cs = getComputedStyle(parent);
    const inner = parent.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const w = Math.max(160, inner);
    const h = cssHeight || cv.clientHeight || 180;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.width = w + "px";
    cv.style.height = h + "px";
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function rgba(hex, a) {
    const v = hex.replace("#", "");
    const n = v.length === 3 ? v.split("").map((c) => c + c).join("") : v;
    const r = parseInt(n.slice(0, 2), 16), g = parseInt(n.slice(2, 4), 16), b = parseInt(n.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
  }

  const niceMax = (v) => {
    if (v <= 0) return 10;
    const mag = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / mag;
    const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return step * mag;
  };

  /* ---------------------------------------------- tooltip plumbing */

  function tipFor(cv) {
    let t = cv.parentElement.querySelector(".chart-tip");
    if (!t) {
      t = document.createElement("div");
      t.className = "chart-tip";
      cv.parentElement.appendChild(t);
    }
    return t;
  }

  /* ============================================================
     Stacked area time series with a dashed benchmark line.
     cfg = { labels:[Date], stack:[{name,color,values}],
             line:{name,color,values,dashed}, unit, height }
     ============================================================ */

  function areaStack(cv, cfg) {
    T = cfg.theme || null;
    const H = cfg.height || 240;
    const { ctx, w, h } = fit(cv, H);
    const padL = 46, padR = 14, padT = 14, padB = 26;
    const pw = w - padL - padR, ph = h - padT - padB;
    const N = cfg.labels.length;
    if (!N) return;

    const totals = cfg.labels.map((_, i) => cfg.stack.reduce((a, s) => a + (s.values[i] || 0), 0));
    const peak = Math.max(...totals, ...(cfg.line ? cfg.line.values : [0]));
    const min = cfg.yMin !== undefined ? cfg.yMin : 0;
    const max = cfg.yMax !== undefined ? cfg.yMax : niceMax(peak * 1.08);

    const X = (i) => padL + (pw * i) / (N - 1);
    const Y = (v) => padT + ph - (ph * (v - min)) / (max - min);

    // grid + y labels
    ctx.strokeStyle = RULE();
    ctx.fillStyle = FAINT();
    ctx.font = MONO;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 1;
    for (let k = 0; k <= 4; k++) {
      const v = min + ((max - min) * k) / 4;
      const y = Math.round(Y(v)) + 0.5;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.fillText(Math.round(v), padL - 9, y);
    }

    // x labels every 4 hours
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let i = 0; i < N; i += Math.max(1, Math.floor(N / 6))) {
      const d = cfg.labels[i];
      ctx.fillText(String(d.getHours()).padStart(2, "0") + ":00", X(i), padT + ph + 8);
    }

    // stacked fills, drawn bottom-up with a 2px surface gap between bands
    const base = new Array(N).fill(min);
    cfg.stack.forEach((s) => {
      ctx.beginPath();
      for (let i = 0; i < N; i++) ctx.lineTo(X(i), Y(base[i] + (s.values[i] || 0) - (cfg.stack.length === 1 ? min : 0)));
      for (let i = N - 1; i >= 0; i--) ctx.lineTo(X(i), Y(base[i]));
      ctx.closePath();
      ctx.fillStyle = rgba(s.color, 0.4);
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i < N; i++) ctx.lineTo(X(i), Y(base[i] + (s.values[i] || 0) - (cfg.stack.length === 1 ? min : 0)));
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.stroke();

      // surface gap so adjacent bands never touch
      ctx.strokeStyle = SURFACE();
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < N; i++) ctx.lineTo(X(i), Y(base[i]) - 1);
      if (base.some((b) => b > min)) ctx.stroke();

      for (let i = 0; i < N; i++) base[i] += (s.values[i] || 0) - (cfg.stack.length === 1 ? min : 0);
    });

    // benchmark line
    if (cfg.line) {
      ctx.save();
      ctx.setLineDash(cfg.line.dashed === false ? [] : [5, 4]);
      ctx.beginPath();
      for (let i = 0; i < N; i++) ctx.lineTo(X(i), Y(cfg.line.values[i] || 0));
      ctx.strokeStyle = cfg.line.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // direct label at the right end, so the benchmark needs no legend lookup
      const last = cfg.line.values[N - 1] || 0;
      ctx.font = SANS;
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillStyle = cfg.line.color;
      ctx.fillText(cfg.line.name, w - padR - 2, Y(last) - 12);
    }

    // hover
    const tip = tipFor(cv);
    cv.onmousemove = (e) => {
      T = cfg.theme || null;
      const r = cv.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const i = Math.round(((mx - padL) / pw) * (N - 1));
      if (i < 0 || i >= N) { tip.style.opacity = 0; return; }
      draw();
      const x = X(i);
      ctx.save();
      ctx.strokeStyle = rgba(INK(), 0.32);
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + ph); ctx.stroke();
      ctx.restore();

      let acc = min;
      cfg.stack.forEach((s) => {
        acc += (s.values[i] || 0) - (cfg.stack.length === 1 ? min : 0);
        ctx.beginPath(); ctx.arc(x, Y(acc), 4.5, 0, 7);
        ctx.fillStyle = s.color; ctx.fill();
        ctx.strokeStyle = SURFACE(); ctx.lineWidth = 2; ctx.stroke();
      });
      if (cfg.line) {
        ctx.beginPath(); ctx.arc(x, Y(cfg.line.values[i] || 0), 4.5, 0, 7);
        ctx.fillStyle = cfg.line.color; ctx.fill();
        ctx.strokeStyle = SURFACE(); ctx.lineWidth = 2; ctx.stroke();
      }

      const d = cfg.labels[i];
      const rows = cfg.stack.map((s) =>
        `<div class="chart-tip__row"><i style="background:${s.color}"></i><span>${s.name}</span><b>${(s.values[i] || 0).toFixed(1)}</b></div>`).join("");
      const lineRow = cfg.line
        ? `<div class="chart-tip__row"><i style="background:${cfg.line.color}"></i><span>${cfg.line.name}</span><b>${(cfg.line.values[i] || 0).toFixed(1)}</b></div>` : "";
      tip.innerHTML =
        `<div class="chart-tip__head">${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}</div>${rows}${lineRow}<div class="chart-tip__unit">${cfg.unit || "kW"}</div>`;
      tip.style.opacity = 1;
      const tw = tip.offsetWidth;
      tip.style.left = Math.min(Math.max(x - tw / 2, 4), w - tw - 4) + "px";
      tip.style.top = padT + "px";
      T = null;
    };
    cv.onmouseleave = () => { tip.style.opacity = 0; draw(); };
    T = null;

    function draw() { areaStackPaint(); }
    function areaStackPaint() {
      // repaint without rebinding handlers
      const saveMove = cv.onmousemove, saveLeave = cv.onmouseleave;
      areaStack(cv, cfg);
      cv.onmousemove = saveMove; cv.onmouseleave = saveLeave;
    }
  }

  /* ============================================================ sparkline */

  function sparkline(cv, values, color, height) {
    const { ctx, w, h } = fit(cv, height || 30);
    if (!values.length) return;
    const min = Math.min(...values), max = Math.max(...values);
    const span = max - min || 1;
    const X = (i) => (w * i) / (values.length - 1);
    const Y = (v) => h - 3 - ((h - 6) * (v - min)) / span;

    ctx.beginPath();
    values.forEach((v, i) => ctx.lineTo(X(i), Y(v)));
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
    ctx.fillStyle = rgba(color, 0.16);
    ctx.fill();

    ctx.beginPath();
    values.forEach((v, i) => ctx.lineTo(X(i), Y(v)));
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(X(values.length - 1), Y(values[values.length - 1]), 2.6, 0, 7);
    ctx.fillStyle = color;
    ctx.fill();
  }

  /* ============================================================ donut */

  function donut(cv, slices, opts) {
    opts = opts || {};
    const H = opts.height || 190;
    const { ctx, w, h } = fit(cv, H);
    const total = slices.reduce((a, s) => a + s.value, 0) || 1;
    const cx = w / 2, cy = h / 2 + 2;
    const R = Math.min(w, h) / 2 - 12;
    const r = R * 0.62;

    let a0 = -Math.PI / 2;
    slices.forEach((s) => {
      const a1 = a0 + (s.value / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, R, a0, a1);
      ctx.arc(cx, cy, r, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = s.color;
      ctx.fill();
      // 2px surface gap between segments
      ctx.strokeStyle = SURFACE();
      ctx.lineWidth = 2;
      ctx.stroke();
      a0 = a1;
    });

    ctx.fillStyle = INK();
    ctx.font = '600 20px "IBM Plex Mono", Consolas, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(opts.centerValue || "", cx, cy + 2);
    ctx.fillStyle = FAINT();
    ctx.font = SANS;
    ctx.fillText(opts.centerLabel || "", cx, cy + 20);
  }

  /* ============================================================ gauge (state of charge) */

  function gauge(cv, pct, color, label) {
    const { ctx, w, h } = fit(cv, 150);
    const cx = w / 2, cy = h - 16;
    const R = Math.min(w / 2 - 10, h - 30);
    const a0 = Math.PI, a1 = Math.PI * 2;

    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, R, a0, a1);
    ctx.strokeStyle = css("--bus-deep");
    ctx.lineWidth = 13;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, R, a0, a0 + (a1 - a0) * Math.min(1, pct / 100));
    ctx.strokeStyle = color;
    ctx.lineWidth = 13;
    ctx.stroke();

    ctx.fillStyle = INK();
    ctx.font = '600 29px "IBM Plex Mono", Consolas, monospace';
    ctx.textAlign = "center";
    ctx.fillText(pct.toFixed(1) + "%", cx, cy - 6);
    ctx.fillStyle = FAINT();
    ctx.font = SANS;
    ctx.fillText(label || "", cx, cy + 12);
  }

  /* ============================================================ bars */

  function bars(cv, data, opts) {
    opts = opts || {};
    T = opts.theme || null;
    const H = opts.height || 210;
    const { ctx, w, h } = fit(cv, H);
    const padL = 42, padR = 12, padT = 12, padB = 30;
    const pw = w - padL - padR, ph = h - padT - padB;
    const max = niceMax(Math.max(...data.map((d) => d.value)) * 1.12);
    const step = pw / data.length;
    const bw = Math.min(38, step * 0.56);

    ctx.strokeStyle = RULE();
    ctx.fillStyle = FAINT();
    ctx.font = MONO;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let k = 0; k <= 4; k++) {
      const v = (max * k) / 4;
      const y = Math.round(padT + ph - (ph * v) / max) + 0.5;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.fillText(Math.round(v), padL - 9, y);
    }

    const tip = tipFor(cv);
    const rects = [];
    data.forEach((d, i) => {
      const x = padL + step * i + (step - bw) / 2;
      const bh = (ph * d.value) / max;
      const y = padT + ph - bh;
      rects.push({ x, y, bw, bh, d });
      // 4px rounded data-end, square against the baseline
      ctx.beginPath();
      const rr = Math.min(4, bh);
      ctx.moveTo(x, padT + ph);
      ctx.lineTo(x, y + rr);
      ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.lineTo(x + bw - rr, y);
      ctx.quadraticCurveTo(x + bw, y, x + bw, y + rr);
      ctx.lineTo(x + bw, padT + ph);
      ctx.closePath();
      ctx.fillStyle = d.color || css("--wind");
      ctx.fill();

      ctx.fillStyle = FAINT();
      ctx.font = SANS;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(d.label, x + bw / 2, padT + ph + 9);
    });

    cv.onmousemove = (e) => {
      T = opts.theme || null;
      const r = cv.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      const hit = rects.find((q) => mx >= q.x - 6 && mx <= q.x + q.bw + 6 && my >= q.y - 8 && my <= padT + ph);
      if (!hit) { tip.style.opacity = 0; return; }
      tip.innerHTML = `<div class="chart-tip__head">${hit.d.label}</div><div class="chart-tip__row"><i style="background:${hit.d.color}"></i><span>${opts.seriesName || "Value"}</span><b>${hit.d.value.toFixed(1)}</b></div><div class="chart-tip__unit">${opts.unit || ""}</div>`;
      tip.style.opacity = 1;
      const tw = tip.offsetWidth;
      tip.style.left = Math.min(Math.max(hit.x + hit.bw / 2 - tw / 2, 4), w - tw - 4) + "px";
      tip.style.top = Math.max(4, hit.y - 8) + "px";
    };
    cv.onmouseleave = () => { tip.style.opacity = 0; };
    T = null;
  }

  return { areaStack, sparkline, donut, gauge, bars, fit, rgba };
})();
