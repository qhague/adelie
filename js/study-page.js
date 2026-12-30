// Study page: stopwatch, weekly garden, and day/week/month/year breakdowns.
(function () {
  let range = "week";
  let widget = null;

  function renderGarden() {
    window.StudyTimer.renderGarden(document.getElementById("study-garden"));
  }

  function seriesFor(r) {
    const S = window.StudyTimer;
    if (r === "day") return S.daySeries(14);
    if (r === "week") return S.weekSeries(8);
    if (r === "month") return S.monthSeries(new Date().getFullYear());
    return S.yearSeries();
  }

  function headlineFor(r) {
    const t = window.StudyTimer.totals();
    const fmt = window.StudyTimer.fmtHours;
    if (r === "day") return "Today: " + fmt(t.day);
    if (r === "week") return "This week: " + fmt(t.week);
    if (r === "month") return "This month: " + fmt(t.month);
    return "This year: " + fmt(t.year);
  }

  function renderChart() {
    const chart = document.getElementById("stat-chart");
    const data = seriesFor(range);
    const max = Math.max(1, ...data.map((d) => d.seconds));
    chart.innerHTML = "";
    data.forEach((d) => {
      const col = document.createElement("div");
      col.className = "bar-col" + (d.isCurrent ? " is-current" : "");

      const val = document.createElement("span");
      val.className = "bar-val";
      val.textContent = d.seconds > 0 ? window.StudyTimer.fmtHours(d.seconds) : "";

      const track = document.createElement("div");
      track.className = "bar-track";
      const fill = document.createElement("div");
      fill.className = "bar-fill";
      fill.style.height = Math.round((d.seconds / max) * 100) + "%";
      if (d.seconds === 0) fill.classList.add("is-zero");
      track.appendChild(fill);

      const label = document.createElement("span");
      label.className = "bar-label";
      label.textContent = d.label;

      col.append(val, track, label);
      chart.appendChild(col);
    });
    document.getElementById("stat-headline").textContent = headlineFor(range);
  }

  function setRange(r) {
    range = r;
    document.querySelectorAll(".stat-tab").forEach((t) => {
      t.classList.toggle("is-active", t.getAttribute("data-range") === r);
    });
    renderChart();
  }

  function renderSeen() {
    window.StudyTimer.renderSeenGarden(document.getElementById("seen-garden"), { cap: 600 });
    const c = window.StudyTimer.seenCount();
    const cnt = document.getElementById("seen-count");
    if (cnt) cnt.textContent = c ? "\u00B7 " + c + " all-time" : "";
  }

  function refreshAll() {
    if (widget) widget.paint();
    renderGarden();
    renderChart();
    renderSeen();
  }

  function setNote(msg, isError) {
    const note = document.getElementById("adj-note");
    if (!note) return;
    note.textContent = msg;
    note.classList.toggle("is-error", !!isError);
  }

  function onSubtract() {
    if (window.StudyTimer.isRunning()) {
      setNote("Stop the timer first, then subtract the extra time.", true);
      return;
    }
    const hoursEl = document.getElementById("adj-hours");
    const minsEl = document.getElementById("adj-mins");
    const hours = Math.max(0, Math.floor(Number(hoursEl.value) || 0));
    const mins = Math.max(0, Math.floor(Number(minsEl.value) || 0));
    const secs = hours * 3600 + mins * 60;
    if (secs <= 0) {
      setNote("Enter how many hours or minutes to remove.", true);
      return;
    }
    const removed = window.StudyTimer.subtract(secs);
    hoursEl.value = "0";
    minsEl.value = "0";
    if (removed <= 0) {
      setNote("There's no logged time this week to remove.", true);
    } else {
      setNote("Removed " + window.StudyTimer.fmtHours(removed) + " from this week.", false);
    }
    refreshAll();
  }

  function render() {
    widget = window.StudyTimer.mountWidget(document.getElementById("study-timer"), {
      onChange: () => {
        renderGarden();
        renderChart();
        renderSeen();
      },
    });
    const subBtn = document.getElementById("adj-subtract");
    if (subBtn) subBtn.addEventListener("click", onSubtract);
    renderGarden();
    setRange(range);
    renderSeen();
  }

  document.querySelectorAll(".stat-tab").forEach((t) => {
    t.addEventListener("click", () => setRange(t.getAttribute("data-range")));
  });

  App.boot({ render });
})();
