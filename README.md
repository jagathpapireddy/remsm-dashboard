# REMSM — Renewable Energy Monitoring System for Microgrids

Front end for a microgrid monitoring and management system: solar, wind, battery
storage and the utility connection on one live single-line diagram, with
generation, demand, state of charge, alerts, reports and maintenance planning.

Built for **SIH25051** (Smart India Hackathon, Government of Odisha — Renewable /
Sustainable Energy, Hardware category) as the UI for the OOMD mini project.

Plain HTML, CSS and JavaScript. No build step, no dependencies, no framework.

---

## Running it

Open `index.html` in a browser. That is the whole setup.

To serve it over HTTP instead (needed if you want to deploy it):

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

Any e-mail and password will sign you in — the build runs on simulated
telemetry. The **role** you pick on the sign-in screen changes which views you
can reach, which is how the role-based access control in the SRS is demonstrated.

| Role | Views |
|---|---|
| Consumer | Overview, Monitoring, Alerts, Reports |
| Technician | the above, plus Analytics, Maintenance and grid islanding |
| Administrator | everything, plus Users |

---

## Views

| View | What it does |
|---|---|
| **Overview** | Live single-line diagram, the four headline readings, 24-hour generation against demand, today's energy mix, recent events, battery state of charge |
| **Monitoring** | Per-source cards for the solar array, wind turbine and battery bank, plus the sensor node table with voltage, current, frequency and temperature |
| **Analytics** | Conversion efficiency over 24 hours, energy by source, and the anomalies detected from threshold breaches |
| **Alerts** | Every event with severity, source and acknowledgement |
| **Maintenance** | Predicted failures with confidence, and the work scheduled against them |
| **Reports** | Generate a daily, monthly or yearly performance report, which opens as a printable document — summary figures, generation profile, energy balance, asset performance and the events in the period. Print it, save it as a PDF from the print dialog, or export the figures as CSV |
| **Users** | Account management and the role-to-view access matrix |

The top bar carries the grid-connection status. Technicians and administrators
can island the microgrid from there and resynchronise it, which changes the power
flow on the diagram.

---

## How it is put together

```
index.html            sign-in
app.html              dashboard shell
assets/css/app.css    the whole visual system
assets/js/sim.js      simulated telemetry — replace this with the real feed
assets/js/charts.js   canvas chart set (area, bar, donut, gauge, sparkline)
assets/js/report.js   builds the printable performance report
assets/js/app.js      routing, views, live refresh
```

### Connecting a real backend

Everything the UI draws comes from `SIM.state` in `assets/js/sim.js`. That module
is the only thing that knows the data is synthetic — it generates plausible
values (solar follows a daylight curve, wind is gusty, demand peaks morning and
evening, the battery integrates the surplus). Replace it with a WebSocket or REST
client that fills the same `state` shape and the rest of the app is unchanged.

The fields the UI reads:

```js
SIM.state = {
  site:    { name, code, capacity },
  mode:    "grid-connected" | "islanded",
  solar, wind, load, grid, batteryPower, soc,    // kW, and % for soc
  irradiance, windSpeed, cellTemp, rotorRpm,
  busVoltage, frequency, efficiency,
  history: { labels, solar, wind, load, soc },   // 24 h at 10-minute steps
  sparks:  { solar, wind, battery, load },       // rolling buffers
  nodes:   [ { id, point, source, v, i, f, temp, last } ],
  events:  [ { id, at, severity, message, source, detail, acknowledged } ]
}
```

---

## Design notes

**The single-line diagram is the hero.** Microgrid operators read an SLD before
anything else, so the dashboard opens with one rather than with a row of KPI
tiles. Current animates along each conductor in the direction of real power, at a
speed proportional to the kilowatts flowing, and a discharging battery reverses
its flow. Motion is used nowhere else, and it respects
`prefers-reduced-motion`.

**Colour is semantic and constant.** Each source owns one hue wherever it appears
— diagram, chart series, legend, sparkline, sensor row:

| | Solar | Wind | Battery | Grid |
|---|---|---|---|---|
| series | `#d48300` | `#00a8e0` | `#5caf54` | `#ae7ee2` |

The set was checked for colourblind separation and contrast against the panel
surface rather than picked by eye. Demand is deliberately *not* given a hue — it
is the benchmark the sources are read against, so it is drawn as a dashed ink
line.

**A report is paper, so the report sheet is paper.** Generating a report opens a
light document over the dark application, laid out for print — ruled tables, a
totals row, signature lines and a footnote on how the figures were derived. Its
chart is drawn from the same four hues, re-stepped and re-validated against a
white surface, so a printed report keeps the identity colours of the screen.

**Numbers are tabular.** Every reading is set in IBM Plex Mono with tabular
figures, so values updating twice a second never shift the layout.

**Structure follows schematic convention** — hairline rules, a heavy busbar,
junction dots — instead of uniform rounded cards with drop shadows.

Type is Archivo for the interface and IBM Plex Mono for readings, loaded from
Google Fonts with system fallbacks.

---

## Accessibility

Keyboard focus is visible throughout, there is a skip link to the main content,
the diagram carries a text description, colour is never the only carrier of
meaning (every status has a label), and the layout holds down to a 360 px
viewport.

---

## Mapping to the OOMD report

The views follow the use case model in the project report:

| Use case | Where it lives |
|---|---|
| Authenticate User | sign-in, with role selection |
| View Dashboard | Overview |
| Monitor Microgrid, and the solar / wind / battery specialisations | Monitoring |
| Acquire Sensor Data | sensor node table |
| Analyze Performance, Detect Anomaly | Analytics |
| Send Notification | Alerts, and the toast raised when an event fires |
| Generate Report | Reports — the document that opens on screen |
| Export Report | the Print / PDF action on the sheet, and CSV from the list |
| Schedule Maintenance, Predict Failure | Maintenance |
| Manage Users, Assign Role | Users |

---

## Licence

MIT.
