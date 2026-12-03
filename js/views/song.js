// Song page (T2): header, daily rank over the song's whole chart life, and the song's sound radar.
// "Compare with a song" (route.cmp = a song id) adds a second song to both charts.
import { drawRadar, radarLegend } from "../charts/radar.js";
import { drawRankLine } from "../charts/rankline.js";
import { loadRanks, monthLabel, monthStart, rankHistory, search } from "../data.js";
import { current } from "../state.js";
import { SERIES, coverHtml, displayCountry, esc, fmt, fmtCompact, hueFor, periodLabel } from "../ui.js";

const tile = (b, span) => `<div class="tile"><b>${b}</b><span>${span}</span></div>`;
const short = (meta, m) => monthLabel(meta, m).replace(/ 20(\d\d)$/, " ’$1"); // Oct ’18
const raw = (name, v) => (name === "Loudness" ? `${v.toFixed(1)} dB` : v.toFixed(2));
const LINE = "#1ed760"; // the song's own rank line
const byline = (db, s) => s.a.map(a => db.artists[a].n).join(", ");

export function render(el, { db, route, go }) {
  const i = db.songById.get(route.id), s = db.songs[i];
  const ci = route.cmp && route.cmp !== s.id ? db.songById.get(route.cmp) : undefined, c = ci != null ? db.songs[ci] : null;
  const peak = Math.min(...s.m.map(e => e[2]));
  const days = s.m.reduce((t, e) => t + e[3], 0);
  const first = s.m[0][0], last = s.m.at(-1)[0];
  const countries = [...new Set(s.a.map(a => db.artists[a].c))].filter(c => c !== "Unknown");
  const swatch = (color, label) => `<span><i style="border-color:${color}"></i>${esc(label)}</span>`;

  el.innerHTML = `
    <div class="hero" style="--hue:${hueFor(s.t)}">
      <div class="hero-row">
        <div class="hero-art">${coverHtml(s, { size: 168 })}</div>
        <div class="grow">
          <div class="kicker">Song</div>
          <h1 class="title${s.t.length > 22 ? " long" : ""}">${esc(s.t)}</h1>
          <div class="chips tight">${s.a.map(a => `<button class="chip" data-artist="${esc(db.artists[a].n)}">${esc(db.artists[a].n)}</button>`).join("")}
            ${countries.map(c => `<button class="chip ghost" data-c="${esc(c)}">${esc(displayCountry(c))}</button>`).join("")}</div>
        </div>
      </div>
      <div class="tiles">
        ${tile(`#${peak}`, "peak rank")}
        ${tile(fmt(days), "days on the chart")}
        ${tile(fmtCompact(s.total), "chart points")}
        ${tile(first === last ? short(db.meta, first) : `${short(db.meta, first)} – ${short(db.meta, last)}`, "first – last month on the chart")}
      </div>
    </div>
    <div class="section">
      <div class="cmp">${c
        ? `<span class="cmp-on"><i style="background:${SERIES[1]}"></i>vs <button class="lk" data-song="${esc(c.id)}">${esc(c.t)}</button> · ${esc(byline(db, c))}<button class="x" data-clear aria-label="Remove comparison">×</button></span>`
        : `<div class="cmp-pick"><input type="search" placeholder="+ Compare with another song" aria-label="Compare with another song" autocomplete="off"><div class="dd" hidden></div></div>`}</div>
      <h2>Rank over time <small>daily · drag to zoom · double-click to reset · shaded: ${esc(periodLabel(db.meta, route))}</small></h2>
      <div class="card">${c ? `<div class="legend">${swatch(LINE, s.t)}${swatch(SERIES[1], c.t)}</div>` : ""}<div class="rl">${db.ranks ? "" : '<div class="skel" style="height:320px"></div>'}</div></div>
      ${s.p ? "" : '<h2>Sound</h2><div class="card"><p class="note">No audio features were found for this song.</p></div>'}
      <h2${s.p ? "" : " hidden"}>Sound <small>percentiles vs all ${fmt(db.songs.length)} chart songs</small></h2>
      <div class="card sig"${s.p ? "" : " hidden"}>
        <svg class="radar"></svg>
        <div>
          <div class="radar-legend"></div>
          ${c && !c.p ? `<p class="note">No audio features were found for ${esc(c.t)}, so it is not in this chart.</p>` : ""}
          <table class="feats">${c?.f ? `<tr><td></td><td class="num">${esc(s.t)}</td><td class="num">${esc(c.t)}</td></tr>` : ""}${db.meta.features.map((f, k) =>
            `<tr><td><button class="lk" data-f="${f}">${f}</button></td><td class="num">${s.f ? raw(f, s.f[k]) : "—"}</td>${c?.f ? `<td class="num">${raw(f, c.f[k])}</td>` : ""}</tr>`).join("")}</table>
          <p class="note">Percentile = share of chart songs with a lower value. Click a feature to see how it changed over the years.</p>
        </div>
      </div>
    </div>`;

  if (s.p) {
    const series = [{ label: s.t, mean: s.p.map(v => v / 100), ci: null, color: SERIES[0] }];
    if (c?.p) series.push({ label: c.t, mean: c.p.map(v => v / 100), ci: null, color: SERIES[1] });
    drawRadar(el.querySelector(".radar"), { axes: db.meta.radar, series, onAxis: f => go({ page: "feature", id: f, cmp: s.id }) });
    el.querySelector(".radar-legend").innerHTML = radarLegend(series);
  }

  if (db.ranks) {
    drawRankLine(el.querySelector(".rl"), {
      history: rankHistory(db, i), meta: db.meta,
      shade: [monthStart(db.meta, route.from), Math.min(monthStart(db.meta, route.to + 1), db.meta.days) - 1],
      compare: c && { history: rankHistory(db, ci), color: SERIES[1], label: c.t, mainLabel: s.t },
    });
  } else {
    loadRanks(db).then(() => { const r = current(); if (r.page === "song" && r.id === s.id) render(el, { db, route: r, go }); });
  }

  const input = el.querySelector(".cmp-pick input");
  if (input) {
    const dd = el.querySelector(".cmp-pick .dd");
    const hits = () => search(db, input.value, 30).filter(h => h.type === "song" && h.idx !== i).slice(0, 6);
    input.oninput = () => {
      const list = hits();
      dd.hidden = !input.value.trim();
      dd.innerHTML = list.length ? list.map(h => {
        const o = db.songs[h.idx];
        return `<button class="it" data-cmp="${esc(o.id)}">${coverHtml(o, { size: 40 })}<div style="min-width:0"><div class="t1">${esc(o.t)}</div><div class="t2">${esc(byline(db, o))}</div></div></button>`;
      }).join("") : '<div class="none">No song found</div>';
    };
    input.onkeydown = e => {
      if (e.key === "Enter" && hits()[0]) go({ cmp: db.songs[hits()[0].idx].id }, { replace: true });
      if (e.key === "Escape") { input.value = ""; dd.hidden = true; }
    };
  }

  el.onclick = e => {
    const b = e.target.closest("[data-artist],[data-c],[data-f],[data-cmp],[data-song],[data-clear]");
    if (!b) return;
    if (b.dataset.cmp) go({ cmp: b.dataset.cmp }, { replace: true });
    else if (b.dataset.song) go({ page: "song", id: b.dataset.song });
    else if (b.dataset.artist) go({ page: "artist", id: b.dataset.artist });
    else if (b.dataset.c) go({ page: "home", country: b.dataset.c });
    else if (b.dataset.f) go({ page: "feature", id: b.dataset.f, cmp: s.id });
    else go({ cmp: null }, { replace: true });
  };
}
