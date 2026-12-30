// Study stopwatch + flower garden for Petal Planner.
//
// Tracks study time as seconds-per-day in App.data.study.daily, plus an
// optional running session (startedAt). The weekly total drives a flower
// garden: one bloom per full hour studied this week, shown on the home page
// and scattered in the background. Both reset naturally each week because the
// weekly total only sums the current Sunday-Saturday window; historical daily
// data is kept for the stats breakdowns.
(function () {
  const BLOOMS = ["\u{1F337}", "\u{1F338}", "\u{1F339}", "\u{1F33A}", "\u{1F33B}", "\u{1F33C}", "\u{1F340}"];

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
      span.textContent = BLOOMS[i % BLOOMS.length];
      span.style.animationDelay = (i % 10) * 0.08 + "s";
      container.appendChild(span);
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
      span.textContent = BLOOMS[i % BLOOMS.length];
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
    paintBackground,
    daySeries,
    weekSeries,
    monthSeries,
    yearSeries,
    totals,
  };
})();
