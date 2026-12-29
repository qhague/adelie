// Home dashboard: greeting, today summary, upcoming countdowns, and stats.
(function () {
  function greetingText() {
    const h = new Date().getHours();
    if (h < 12) return "Good morning!";
    if (h < 18) return "Good afternoon!";
    return "Good evening!";
  }

  function renderToday() {
    const key = App.todayKey();
    const counts = App.countsFor(key);
    document.getElementById("today-counts").textContent =
      counts.total === 0
        ? "No tasks yet"
        : `${counts.total} task${counts.total > 1 ? "s" : ""} \u00B7 ${counts.done} done \u00B7 ${counts.left} left`;

    const list = document.getElementById("today-list");
    const empty = document.getElementById("today-empty");
    list.innerHTML = "";
    const tasks = App.tasksFor(key);
    empty.hidden = tasks.length > 0;
    tasks.slice(0, 6).forEach((t) => {
      const li = document.createElement("li");
      li.className = "mini-item" + (t.done ? " is-done" : "");
      const dot = document.createElement("span");
      dot.className = "mini-dot";
      dot.textContent = t.done ? "\u2713" : "\u2740";
      const span = document.createElement("span");
      span.textContent = t.text;
      li.append(dot, span);
      list.appendChild(li);
    });
    if (tasks.length > 6) {
      const li = document.createElement("li");
      li.className = "mini-more";
      li.textContent = `+${tasks.length - 6} more`;
      list.appendChild(li);
    }
  }

  function renderCountdowns() {
    const host = document.getElementById("home-countdowns");
    const empty = document.getElementById("countdowns-empty");
    host.innerHTML = "";
    const today = App.todayKey();
    const upcoming = (App.data.countdowns || [])
      .map((c) => ({ ...c, days: App.daysBetween(today, c.date) }))
      .filter((c) => c.days >= 0)
      .sort((a, b) => a.days - b.days)
      .slice(0, 4);
    empty.hidden = upcoming.length > 0;
    upcoming.forEach((c) => {
      const li = document.createElement("li");
      li.className = "countdown-mini-item";
      const label = document.createElement("span");
      label.className = "cm-label";
      label.textContent = (c.emoji ? c.emoji + " " : "") + c.title;
      const num = document.createElement("span");
      num.className = "cm-num";
      num.textContent = c.days === 0 ? "Today!" : c.days + (c.days === 1 ? " day" : " days");
      li.append(label, num);
      host.appendChild(li);
    });
  }

  function renderStats() {
    const s = App.globalStats();
    const host = document.getElementById("home-stats");
    host.innerHTML = "";
    const items = [
      { n: s.total, label: "tasks" },
      { n: s.done, label: "done" },
      { n: s.left, label: "to go" },
    ];
    items.forEach((it) => {
      const box = document.createElement("div");
      box.className = "stat-box";
      const n = document.createElement("div");
      n.className = "stat-num";
      n.textContent = it.n;
      const l = document.createElement("div");
      l.className = "stat-label";
      l.textContent = it.label;
      box.append(n, l);
      host.appendChild(box);
    });

    // A little garden: one bloom per completed task (capped).
    const garden = document.getElementById("bloom-garden");
    const blooms = ["\u{1F337}", "\u{1F338}", "\u{1F339}", "\u{1F33A}", "\u{1F33B}", "\u{1F33C}"];
    garden.textContent = "";
    const n = Math.min(s.done, 24);
    for (let i = 0; i < n; i++) {
      const span = document.createElement("span");
      span.textContent = blooms[i % blooms.length];
      garden.appendChild(span);
    }
  }

  function renderStudy() {
    if (!window.StudyTimer) return;
    window.StudyTimer.renderGarden(document.getElementById("study-garden-home"), { cap: 40 });
    window.StudyTimer.mountWidget(document.getElementById("study-timer-home"), {
      onChange: () => {
        window.StudyTimer.renderGarden(document.getElementById("study-garden-home"), { cap: 40 });
      },
    });
  }

  function render() {
    document.getElementById("greeting").textContent = greetingText();
    document.getElementById("today-line").textContent = App.formatLong(App.todayKey());
    renderToday();
    renderCountdowns();
    renderStats();
    renderStudy();
  }

  document.addEventListener("petal:synced", render);
  App.boot({ isLoginHost: true, render });
})();
