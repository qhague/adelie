// Study page: stopwatch, weekly garden, and day/week/month/year breakdowns.
(function () {
  let range = "week";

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

  function render() {
    window.StudyTimer.mountWidget(document.getElementById("study-timer"), {
      onChange: () => {
        renderGarden();
        renderChart();
      },
    });
    renderGarden();
    setRange(range);
  }

  document.querySelectorAll(".stat-tab").forEach((t) => {
    t.addEventListener("click", () => setRange(t.getAttribute("data-range")));
  });

  App.boot({ render });
})();
