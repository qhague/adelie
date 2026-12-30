// Study stopwatch + flower garden for Petal Planner.
//
// Tracks study time as seconds-per-day in App.data.study.daily, plus an
// optional running session (startedAt). The weekly total drives a flower
// garden: one bloom per full hour studied this week, shown on the home page
// and scattered in the background. Both reset naturally each week because the
// weekly total only sums the current Sunday-Saturday window; historical daily
// data is kept for the stats breakdowns.
(function () {
  // ---------- Procedural flowers ----------
  // Each flower is generated deterministically from an integer seed, so a given
  // index always grows the same bloom. Varying petal count, shape, colors,
  // layering and center gives effectively unlimited flower types while staying
  // on the pink/rose/lilac theme.
  const HUE_BANDS = [
    [330, 358], // pink
    [300, 330], // magenta / orchid
    [262, 296], // lilac / purple
    [12, 42], // peach / warm
    [348, 372], // rose / red-pink (wraps past 360)
  ];

  // Each week starts its flower seeds at a different point in the ~4.3e9 (2^32)
  // seed space, so every week grows a fresh-looking garden. We offset by the
  // week index times a large constant that is odd (hence coprime to 2^32), so
  // the per-week starting seeds are spread evenly and never collide across a
  // 2^32-week span. Flowers within a week are base, base+1, base+2, ...; the
  // generator's hashing makes even adjacent seeds look very different.
  const WEEK_STRIDE = 2246822519; // 0x85EBCA77, odd => coprime to 2^32

  function weekIndexForDate(d) {
    const sow = App.startOfWeek(d);
    // Count whole weeks from the epoch using a UTC day number so daylight-
    // saving shifts can't nudge the division across a boundary.
    const days = Math.round(Date.parse(App.toKey(sow) + "T00:00:00Z") / 86400000);
    return Math.floor(days / 7);
  }

  function currentWeekIndex() {
    return weekIndexForDate(new Date());
  }

  // Base seed for a week's garden (its first flower).
  function weekBaseSeed(weekIndex) {
    return (((weekIndex >>> 0) * WEEK_STRIDE)) >>> 0;
  }

  // Deterministic seed for the i-th flower of the current week.
  function flowerSeed(i) {
    return (weekBaseSeed(currentWeekIndex()) + i) >>> 0;
  }

  // Every flower seed earned across all weeks that have study time (including
  // the current week and any live running session), oldest week first.
  function seenFlowerSeeds() {
    const daily = study().daily;
    const byWeek = {};
    Object.keys(daily).forEach((k) => {
      const wi = weekIndexForDate(App.fromKey(k));
      byWeek[wi] = (byWeek[wi] || 0) + daily[k];
    });
    if (isRunning()) {
      const wi = currentWeekIndex();
      byWeek[wi] = (byWeek[wi] || 0) + liveSeconds();
    }
    const seeds = [];
    Object.keys(byWeek)
      .map(Number)
      .sort((a, b) => a - b)
      .forEach((wi) => {
        const flowers = Math.floor(byWeek[wi] / 3600);
        const base = weekBaseSeed(wi);
        for (let i = 0; i < flowers; i++) seeds.push((base + i) >>> 0);
      });
    return seeds;
  }

  function seenCount() {
    return seenFlowerSeeds().length;
  }

  function rngFromSeed(seed) {
    let s = (seed * 2654435761) >>> 0;
    s = s || 1;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return (s >>> 0) / 4294967296;
    };
  }

  function flowerSVG(seed) {
    const rng = rngFromSeed((seed | 0) + 1);
    const band = HUE_BANDS[Math.floor(rng() * HUE_BANDS.length)];
    const hue = Math.round(band[0] + rng() * (band[1] - band[0])) % 360;
    const petals = 5 + Math.floor(rng() * 5); // 5..9
    const len = 30 + rng() * 14;
    const wid = 9 + rng() * 11;
    const sat = 72 + rng() * 20;
    const lTip = 88 + rng() * 7;
    const lBase = 60 + rng() * 14;
    const rot = Math.round(rng() * 360);
    const tipCtrl = 0.78 + rng() * 0.18;
    const centerPalette = ["#ffd84d", "#ffc73a", "#ffb703", "#fff0a8", "#ff9ec9", "#ffe08a"];
    const center = centerPalette[Math.floor(rng() * centerPalette.length)];
    const cR = 8 + rng() * 5;
    const layered = rng() < 0.55;
    const uid = "pf" + ((seed | 0) >>> 0).toString(36) + Math.floor(rng() * 46655).toString(36);

    const petalPath = (L, W, tc) =>
      `M0 0 C ${W.toFixed(1)} ${(-L * 0.32).toFixed(1)}, ${(W * 0.72).toFixed(1)} ${(-L * tc).toFixed(1)}, 0 ${(-L).toFixed(1)} ` +
      `C ${(-W * 0.72).toFixed(1)} ${(-L * tc).toFixed(1)}, ${(-W).toFixed(1)} ${(-L * 0.32).toFixed(1)}, 0 0 Z`;

    const grad =
      `<radialGradient id="${uid}" cx="50%" cy="80%" r="78%">` +
      `<stop offset="0%" stop-color="hsl(${hue} ${sat.toFixed(0)}% ${Math.min(96, lTip).toFixed(0)}%)"/>` +
      `<stop offset="100%" stop-color="hsl(${hue} ${sat.toFixed(0)}% ${lBase.toFixed(0)}%)"/>` +
      `</radialGradient>`;
    const gradInner = layered
      ? `<radialGradient id="${uid}i" cx="50%" cy="80%" r="78%">` +
        `<stop offset="0%" stop-color="hsl(${(hue + 12) % 360} ${sat.toFixed(0)}% ${Math.min(97, lTip + 3).toFixed(0)}%)"/>` +
        `<stop offset="100%" stop-color="hsl(${(hue + 12) % 360} ${sat.toFixed(0)}% ${Math.min(82, lBase + 12).toFixed(0)}%)"/>` +
        `</radialGradient>`
      : "";
    const stroke = `hsl(${hue} ${sat.toFixed(0)}% ${Math.max(40, lBase - 14).toFixed(0)}%)`;

    const step = 360 / petals;
    let petalsSvg = "";
    for (let k = 0; k < petals; k++) {
      petalsSvg += `<path d="${petalPath(len, wid, tipCtrl)}" fill="url(#${uid})" stroke="${stroke}" stroke-width="0.8" transform="rotate(${(k * step).toFixed(1)})"/>`;
    }
    let innerSvg = "";
    if (layered) {
      const L2 = len * 0.62, W2 = wid * 0.72;
      for (let k = 0; k < petals; k++) {
        innerSvg += `<path d="${petalPath(L2, W2, tipCtrl)}" fill="url(#${uid}i)" stroke="${stroke}" stroke-width="0.6" transform="rotate(${(k * step + step / 2).toFixed(1)})"/>`;
      }
    }
    let dots = "";
    const dotN = 4 + Math.floor(rng() * 5);
    for (let d = 0; d < dotN; d++) {
      const a = ((360 / dotN) * d) * Math.PI / 180;
      const rr = cR * 0.45;
      dots += `<circle cx="${(Math.cos(a) * rr).toFixed(1)}" cy="${(Math.sin(a) * rr).toFixed(1)}" r="${(cR * 0.16).toFixed(1)}" fill="rgba(150,95,25,0.5)"/>`;
    }

    return (
      `<svg viewBox="-50 -50 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">` +
      `<defs>${grad}${gradInner}</defs>` +
      `<g transform="rotate(${rot})">${petalsSvg}${innerSvg}</g>` +
      `<circle cx="0" cy="0" r="${cR.toFixed(1)}" fill="${center}"/>` +
      `<g transform="rotate(${rot})">${dots}</g>` +
      `</svg>`
    );
  }

  function study() {
    if (!App.data.study) App.data.study = { daily: {}, running: null };
    if (!App.data.study.daily) App.data.study.daily = {};
    return App.data.study;
  }

  function isRunning() {
    return !!(study().running && study().running.startedAt);
  }

  function liveSeconds() {
    if (!isRunning()) return 0;
    const started = Date.parse(study().running.startedAt);
    return Math.max(0, Math.floor((Date.now() - started) / 1000));
  }

  // Seconds finalized on a given day (does not include a live running session).
  function daySeconds(key) {
    return study().daily[key] || 0;
  }

  function weekStartKey(d) {
    return App.toKey(App.startOfWeek(d || new Date()));
  }

  // Total seconds this week, including any running session started this week.
  function weekSeconds() {
    const start = App.startOfWeek(new Date());
    let sum = 0;
    for (let i = 0; i < 7; i++) {
      const dt = new Date(start);
      dt.setDate(start.getDate() + i);
      sum += daySeconds(App.toKey(dt));
    }
    if (isRunning()) {
      const startedKey = App.toKey(new Date(study().running.startedAt));
      const weekKeys = [];
      for (let i = 0; i < 7; i++) {
        const dt = new Date(start);
        dt.setDate(start.getDate() + i);
        weekKeys.push(App.toKey(dt));
      }
      if (weekKeys.indexOf(startedKey) !== -1) sum += liveSeconds();
    }
    return sum;
  }

  function flowersThisWeek() {
    return Math.floor(weekSeconds() / 3600);
  }

  // ---------- Controls ----------
  function start() {
    if (isRunning()) return;
    study().running = { startedAt: new Date().toISOString() };
    App.scheduleSave("Start study session");
    emit();
  }

  function stop() {
    if (!isRunning()) return;
    const started = study().running.startedAt;
    const elapsed = Math.max(0, Math.floor((Date.now() - Date.parse(started)) / 1000));
    const key = App.toKey(new Date(started));
    study().daily[key] = (study().daily[key] || 0) + elapsed;
    study().running = null;
    App.scheduleSave("Stop study session");
    emit();
  }

  function toggle() {
    if (isRunning()) stop();
    else start();
  }

  // Remove up to `secs` seconds from this week's logged time, taking from the
  // most recent day first and clamping each day at 0. Used to fix an
  // accidentally long session (timer left running). Fewer seconds => fewer
  // flowers. Returns the number of seconds actually removed.
  function subtract(secs) {
    secs = Math.max(0, Math.floor(secs || 0));
    if (!secs) return 0;
    const start = App.startOfWeek(new Date());
    const keys = [];
    for (let i = 0; i < 7; i++) {
      const dt = new Date(start);
      dt.setDate(start.getDate() + i);
      keys.push(App.toKey(dt));
    }
    let remaining = secs;
    for (let i = keys.length - 1; i >= 0 && remaining > 0; i--) {
      const k = keys[i];
      const have = study().daily[k] || 0;
      if (!have) continue;
      const take = Math.min(have, remaining);
      study().daily[k] = have - take;
      if (!study().daily[k]) delete study().daily[k];
      remaining -= take;
    }
    const removed = secs - remaining;
    if (removed > 0) {
      App.scheduleSave("Adjust study time");
      emit();
      paintBackground();
    }
    return removed;
  }

  function emit() {
    document.dispatchEvent(new CustomEvent("petal:study"));
  }

  // ---------- Formatting ----------
  function fmtClock(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return `${h}:${pad(m)}:${pad(sec)}`;
  }
  function fmtHours(totalSeconds) {
    const hrs = totalSeconds / 3600;
    if (hrs === 0) return "0 h";
    if (hrs < 1) return (Math.round(hrs * 60)) + " min";
    return (Math.round(hrs * 10) / 10) + " h";
  }

  // ---------- Stopwatch widget ----------
  // Mounts into a container; ticks each second while running; calls onTick.
  function mountWidget(container, options) {
    const opts = options || {};
    if (!container) return;
    container.innerHTML = "";
    container.classList.add("study-timer");

    const clock = document.createElement("div");
    clock.className = "study-clock";

    const sub = document.createElement("div");
    sub.className = "study-sub";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-primary study-btn";

    btn.addEventListener("click", () => {
      toggle();
      paint();
      if (opts.onChange) opts.onChange();
    });

    container.append(clock, btn, sub);

    let lastFlowers = -1;
    function paint() {
      const wk = weekSeconds();
      clock.textContent = fmtClock(wk);
      clock.classList.toggle("is-running", isRunning());
      btn.textContent = isRunning() ? "\u23F8 Stop" : "\u25B6 Start studying";
      btn.classList.toggle("btn-ghost", isRunning());
      btn.classList.toggle("btn-primary", !isRunning());
      const f = flowersThisWeek();
      sub.innerHTML =
        `This week: <strong>${fmtHours(wk)}</strong> \u00B7 ${f} flower${f === 1 ? "" : "s"} earned \u{1F33C}`;
      if (f !== lastFlowers) {
        lastFlowers = f;
        if (opts.onChange) opts.onChange();
        paintBackground();
      }
    }

    paint();
    // Keep a single ticking interval per widget.
    if (container._tick) clearInterval(container._tick);
    container._tick = setInterval(() => {
      if (isRunning()) paint();
    }, 1000);

    return { paint };
  }

  // ---------- Garden (one bloom per hour this week) ----------
  function renderGarden(container, opts) {
    if (!container) return;
    const cap = (opts && opts.cap) || 80;
    const n = Math.min(flowersThisWeek(), cap);
    container.innerHTML = "";
    container.classList.add("study-garden");
    if (n === 0) {
      const hint = document.createElement("span");
      hint.className = "garden-hint";
      hint.textContent = "Study an hour to grow your first flower \u{1F331}";
      container.appendChild(hint);
      return;
    }
    for (let i = 0; i < n; i++) {
      const span = document.createElement("span");
      span.className = "garden-bloom";
      span.innerHTML = flowerSVG(flowerSeed(i));
      span.style.animationDelay = (i % 10) * 0.08 + "s";
      container.appendChild(span);
    }
  }

  // ---------- Collected garden (every flower earned, all weeks) ----------
  function renderSeenGarden(container, opts) {
    if (!container) return;
    const cap = (opts && opts.cap) || 600;
    const seeds = seenFlowerSeeds();
    container.innerHTML = "";
    container.classList.add("study-garden");
    if (seeds.length === 0) {
      const hint = document.createElement("span");
      hint.className = "garden-hint";
      hint.textContent = "Flowers you grow each week are collected here \u{1F331}";
      container.appendChild(hint);
      return;
    }
    const n = Math.min(seeds.length, cap);
    for (let i = 0; i < n; i++) {
      const span = document.createElement("span");
      span.className = "garden-bloom";
      span.innerHTML = flowerSVG(seeds[i]);
      span.style.animationDelay = (i % 12) * 0.05 + "s";
      container.appendChild(span);
    }
    if (seeds.length > cap) {
      const more = document.createElement("span");
      more.className = "garden-hint garden-more";
      more.textContent = "+" + (seeds.length - cap) + " more";
      container.appendChild(more);
    }
  }

  // ---------- Background flowers (subtle, across pages) ----------
  function paintBackground() {
    const field = document.querySelector(".petal-field");
    if (!field) return;
    field.querySelectorAll(".earned-bloom").forEach((el) => el.remove());
    const n = Math.min(flowersThisWeek(), 40);
    for (let i = 0; i < n; i++) {
      const span = document.createElement("span");
      span.className = "earned-bloom";
      span.innerHTML = flowerSVG(flowerSeed(i));
      // Deterministic-ish scatter so it does not jump around every repaint.
      const seed = (i * 97) % 100;
      const seed2 = (i * 53) % 100;
      span.style.left = seed + "%";
      span.style.top = seed2 + "%";
      span.style.fontSize = 1.1 + ((i * 7) % 10) / 10 + "rem";
      field.appendChild(span);
    }
  }

  // ---------- Stats helpers ----------
  function sumBetween(startKey, endKey) {
    const daily = study().daily;
    let sum = 0;
    Object.keys(daily).forEach((k) => {
      if (k >= startKey && k <= endKey) sum += daily[k];
    });
    return sum;
  }
  function sumPrefix(prefix) {
    const daily = study().daily;
    let sum = 0;
    Object.keys(daily).forEach((k) => {
      if (k.indexOf(prefix) === 0) sum += daily[k];
    });
    return sum;
  }

  // Series builders return [{ label, seconds, isCurrent }]
  function daySeries(count) {
    const out = [];
    const today = new Date();
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = App.toKey(d);
      out.push({
        label: d.toLocaleDateString(undefined, { weekday: "narrow" }) + " " + d.getDate(),
        seconds: daySeconds(key) + (i === 0 && isToday(key) ? 0 : 0),
        isCurrent: i === 0,
      });
    }
    // Add live running to today's bar.
    if (isRunning()) {
      const last = out[out.length - 1];
      if (last) last.seconds += liveSeconds();
    }
    return out;
  }
  function weekSeries(count) {
    const out = [];
    const base = App.startOfWeek(new Date());
    for (let i = count - 1; i >= 0; i--) {
      const start = new Date(base);
      start.setDate(base.getDate() - i * 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      out.push({
        label: (start.getMonth() + 1) + "/" + start.getDate(),
        seconds: sumBetween(App.toKey(start), App.toKey(end)),
        isCurrent: i === 0,
      });
    }
    if (isRunning()) out[out.length - 1].seconds += liveSeconds();
    return out;
  }
  function monthSeries(year) {
    const names = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
    const out = [];
    const now = new Date();
    for (let m = 0; m < 12; m++) {
      const prefix = year + "-" + String(m + 1).padStart(2, "0");
      out.push({
        label: names[m],
        seconds: sumPrefix(prefix),
        isCurrent: year === now.getFullYear() && m === now.getMonth(),
      });
    }
    if (isRunning() && year === now.getFullYear()) out[now.getMonth()].seconds += liveSeconds();
    return out;
  }
  function yearSeries() {
    const daily = study().daily;
    const years = {};
    Object.keys(daily).forEach((k) => {
      const y = k.slice(0, 4);
      years[y] = (years[y] || 0) + daily[k];
    });
    const now = new Date();
    const thisYear = String(now.getFullYear());
    if (!(thisYear in years)) years[thisYear] = 0;
    if (isRunning()) years[thisYear] += liveSeconds();
    return Object.keys(years)
      .sort()
      .map((y) => ({ label: y, seconds: years[y], isCurrent: y === thisYear }));
  }

  function isToday(key) {
    return key === App.todayKey();
  }

  function totals() {
    const now = new Date();
    return {
      day: daySeconds(App.todayKey()) + (isRunning() && isToday(App.toKey(new Date(study().running.startedAt))) ? liveSeconds() : 0),
      week: weekSeconds(),
      month: sumPrefix(now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0")) + (isRunning() ? liveSeconds() : 0),
      year: sumPrefix(String(now.getFullYear())) + (isRunning() ? liveSeconds() : 0),
    };
  }

  window.StudyTimer = {
    isRunning,
    start,
    stop,
    toggle,
    subtract,
    weekSeconds,
    flowersThisWeek,
    fmtClock,
    fmtHours,
    mountWidget,
    renderGarden,
    renderSeenGarden,
    seenFlowerSeeds,
    seenCount,
    paintBackground,
    flowerSVG,
    daySeries,
    weekSeries,
    monthSeries,
    yearSeries,
    totals,
  };
})();
