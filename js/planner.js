// Planner page: day / week / month views with per-day task counts.
(function () {
  let view = "day";
  let anchor = App.todayKey(); // selected date key

  const root = document.getElementById("view-root");
  const rangeLabel = document.getElementById("range-label");

  // ---------- Mutations ----------
  function addTask(dayKey, textValue) {
    const text = textValue.trim();
    if (!text) return;
    const tasks = App.tasksFor(dayKey).slice();
    tasks.push({ id: App.newId("t"), text, done: false, updatedAt: new Date().toISOString() });
    App.setTasks(dayKey, tasks);
    App.scheduleSave(`Add task on ${dayKey}`);
    render();
  }
  function toggleTask(dayKey, id, done) {
    App.setTasks(
      dayKey,
      App.tasksFor(dayKey).map((t) =>
        t.id === id ? { ...t, done, updatedAt: new Date().toISOString() } : t
      )
    );
    App.scheduleSave(`Update task on ${dayKey}`);
    render();
  }
  function editTask(dayKey, id, text) {
    App.setTasks(
      dayKey,
      App.tasksFor(dayKey).map((t) =>
        t.id === id ? { ...t, text, updatedAt: new Date().toISOString() } : t
      )
    );
    App.scheduleSave(`Edit task on ${dayKey}`);
    render();
  }
  function deleteTask(dayKey, id) {
    App.setTasks(dayKey, App.tasksFor(dayKey).filter((t) => t.id !== id));
    App.scheduleSave(`Delete task on ${dayKey}`);
    render();
  }

  // ---------- Shared task row ----------
  function taskRow(dayKey, task, compact) {
    const li = document.createElement("li");
    li.className = "task-item" + (task.done ? " is-done" : "") + (compact ? " compact" : "");

    const check = document.createElement("input");
    check.type = "checkbox";
    check.className = "task-check";
    check.checked = !!task.done;
    check.setAttribute("aria-label", "Mark done");
    check.addEventListener("change", () => toggleTask(dayKey, task.id, check.checked));

    const text = document.createElement("span");
    text.className = "task-text";
    text.textContent = task.text;
    if (!compact) {
      text.title = "Double-click to edit";
      text.addEventListener("dblclick", () => beginEdit(li, dayKey, task));
    }
    // Mark tasks that rolled over from an earlier day (only while still on
    // today and unfinished).
    if (task.carriedFrom && !task.done && dayKey === App.todayKey()) {
      const from = App.fromKey(task.carriedFrom).toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      });
      const badge = document.createElement("span");
      badge.className = "task-carried";
      badge.textContent = "\u21AA from " + from;
      badge.title = "Carried over from " + from;
      text.appendChild(badge);
    }

    const actions = document.createElement("div");
    actions.className = "task-actions";
    if (!compact) {
      const editBtn = iconBtn("\u270E", "Edit task", () => beginEdit(li, dayKey, task));
      const delBtn = iconBtn("\u2715", "Delete task", () => deleteTask(dayKey, task.id), true);
      actions.append(editBtn, delBtn);
    } else {
      const delBtn = iconBtn("\u2715", "Delete task", () => deleteTask(dayKey, task.id), true);
      actions.append(delBtn);
    }

    li.append(check, text, actions);
    return li;
  }

  function iconBtn(label, aria, onClick, danger) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "icon-btn" + (danger ? " danger" : "");
    b.textContent = label;
    b.setAttribute("aria-label", aria);
    b.title = aria;
    b.addEventListener("click", onClick);
    return b;
  }

  function beginEdit(li, dayKey, task) {
    li.innerHTML = "";
    const input = document.createElement("input");
    input.className = "task-edit-input";
    input.type = "text";
    input.value = task.text;
    input.maxLength = 200;
    const save = iconBtn("\u2713", "Save edit", commit);
    const cancel = iconBtn("\u2715", "Cancel edit", render, true);
    function commit() {
      const val = input.value.trim();
      if (val) editTask(dayKey, task.id, val);
      else render();
    }
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") commit();
      if (e.key === "Escape") render();
    });
    const actions = document.createElement("div");
    actions.className = "task-actions";
    actions.append(save, cancel);
    li.append(input, actions);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }

  function countsBadge(dayKey) {
    const c = App.countsFor(dayKey);
    const span = document.createElement("span");
    span.className = "counts-pill";
    if (c.total === 0) {
      span.classList.add("is-empty");
      span.textContent = "0";
    } else {
      span.textContent = `${c.done}/${c.total}`;
    }
    return span;
  }

  function addForm(dayKey, placeholder) {
    const form = document.createElement("form");
    form.className = "add-form";
    const input = document.createElement("input");
    input.className = "text-input";
    input.type = "text";
    input.placeholder = placeholder || "Add a task...";
    input.maxLength = 200;
    const btn = document.createElement("button");
    btn.className = "btn btn-primary";
    btn.type = "submit";
    btn.textContent = "Add";
    form.append(input, btn);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      addTask(dayKey, input.value);
      input.value = "";
    });
    return form;
  }

  // ---------- Day view ----------
  function renderDay() {
    const c = App.countsFor(anchor);
    const wrap = document.createElement("div");
    wrap.className = "day-view";

    const head = document.createElement("div");
    head.className = "day-head";
    const counts = document.createElement("p");
    counts.className = "counts-line";
    counts.textContent =
      c.total === 0
        ? "Nothing planned yet"
        : `${c.total} task${c.total > 1 ? "s" : ""} \u00B7 ${c.done} done \u00B7 ${c.left} left`;
    head.appendChild(counts);
    wrap.appendChild(head);

    wrap.appendChild(addForm(anchor, "Add something to do..."));

    const list = document.createElement("ul");
    list.className = "task-list";
    const tasks = App.tasksFor(anchor);
    tasks.forEach((t) => list.appendChild(taskRow(anchor, t, false)));
    wrap.appendChild(list);

    if (tasks.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Nothing planned yet. Add your first task! \u2661";
      wrap.appendChild(empty);
    }
    root.appendChild(wrap);
  }

  // ---------- Week view ----------
  function renderWeek() {
    const start = App.startOfWeek(App.fromKey(anchor));
    const grid = document.createElement("div");
    grid.className = "week-grid";
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = App.toKey(d);
      const col = document.createElement("div");
      col.className = "week-col" + (key === App.todayKey() ? " is-today" : "");

      const colHead = document.createElement("div");
      colHead.className = "week-col-head";
      const name = document.createElement("span");
      name.className = "week-dow";
      name.textContent = d.toLocaleDateString(undefined, { weekday: "short" });
      const dn = document.createElement("span");
      dn.className = "week-dnum";
      dn.textContent = d.getDate();
      dn.title = "Open day view";
      dn.addEventListener("click", () => {
        anchor = key;
        view = "day";
        render();
      });
      colHead.append(name, dn, countsBadge(key));
      col.appendChild(colHead);

      const list = document.createElement("ul");
      list.className = "task-list";
      App.tasksFor(key).forEach((t) => list.appendChild(taskRow(key, t, true)));
      col.appendChild(list);

      col.appendChild(addForm(key, "+ add"));
      grid.appendChild(col);
    }
    root.appendChild(grid);
  }

  // ---------- Month view ----------
  function renderMonth() {
    const anchorD = App.fromKey(anchor);
    const year = anchorD.getFullYear();
    const month = anchorD.getMonth();
    const first = new Date(year, month, 1);
    const gridStart = App.startOfWeek(first);

    const grid = document.createElement("div");
    grid.className = "month-grid";

    ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach((d) => {
      const h = document.createElement("div");
      h.className = "month-dow";
      h.textContent = d;
      grid.appendChild(h);
    });

    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      const key = App.toKey(d);
      const inMonth = d.getMonth() === month;
      const c = App.countsFor(key);
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className =
        "month-cell" +
        (inMonth ? "" : " out") +
        (key === App.todayKey() ? " is-today" : "");
      cell.addEventListener("click", () => {
        anchor = key;
        view = "day";
        render();
      });

      const dn = document.createElement("span");
      dn.className = "month-dnum";
      dn.textContent = d.getDate();
      cell.appendChild(dn);

      if (c.total > 0) {
        const pill = document.createElement("span");
        pill.className = "month-count" + (c.left === 0 ? " all-done" : "");
        pill.textContent = c.done + "/" + c.total;
        cell.appendChild(pill);

        const dots = document.createElement("span");
        dots.className = "month-dots";
        const n = Math.min(c.total, 4);
        for (let j = 0; j < n; j++) {
          const dot = document.createElement("i");
          dot.className = "month-dot";
          dots.appendChild(dot);
        }
        cell.appendChild(dots);
      }

      // Countdown marker on this date.
      if ((App.data.countdowns || []).some((cd) => cd.date === key)) {
        const flag = document.createElement("span");
        flag.className = "month-flag";
        flag.textContent = "\u2726";
        cell.appendChild(flag);
      }

      grid.appendChild(cell);
    }
    root.appendChild(grid);
  }

  // ---------- Navigation ----------
  function updateRangeLabel() {
    const d = App.fromKey(anchor);
    if (view === "day") {
      rangeLabel.textContent = App.formatLong(anchor);
    } else if (view === "week") {
      const start = App.startOfWeek(d);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      const fmt = (x) => x.toLocaleDateString(undefined, { month: "short", day: "numeric" });
      rangeLabel.textContent = `${fmt(start)} \u2013 ${fmt(end)}`;
    } else {
      rangeLabel.textContent = d.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      });
    }
  }

  function shift(dir) {
    const d = App.fromKey(anchor);
    if (view === "day") d.setDate(d.getDate() + dir);
    else if (view === "week") d.setDate(d.getDate() + dir * 7);
    else d.setMonth(d.getMonth() + dir);
    anchor = App.toKey(d);
    render();
  }

  function setView(v) {
    view = v;
    render();
  }

  function render() {
    document.querySelectorAll(".view-tab").forEach((t) => {
      t.classList.toggle("is-active", t.getAttribute("data-view") === view);
    });
    updateRangeLabel();
    root.innerHTML = "";
    if (view === "day") renderDay();
    else if (view === "week") renderWeek();
    else renderMonth();
  }

  // ---------- Wire up ----------
  document.querySelectorAll(".view-tab").forEach((t) => {
    t.addEventListener("click", () => setView(t.getAttribute("data-view")));
  });
  document.getElementById("prev-btn").addEventListener("click", () => shift(-1));
  document.getElementById("next-btn").addEventListener("click", () => shift(1));
  document.getElementById("today-btn").addEventListener("click", () => {
    anchor = App.todayKey();
    render();
  });
  document.addEventListener("petal:synced", render);

  App.boot({ render });
})();
