// Countdowns page: add/edit/delete target dates (exams, events) with
// days-remaining shown big and bloomy.
(function () {
  const form = document.getElementById("cd-form");
  const titleInput = document.getElementById("cd-title");
  const dateInput = document.getElementById("cd-date");
  const emojiSelect = document.getElementById("cd-emoji");

  function addCountdown(title, date, emoji) {
    App.data.countdowns.push({
      id: App.newId("c"),
      title: title.trim(),
      date,
      emoji: emoji || "",
      updatedAt: new Date().toISOString(),
    });
    App.scheduleSave("Add countdown");
    render();
  }
  function deleteCountdown(id) {
    App.data.countdowns = App.data.countdowns.filter((c) => c.id !== id);
    App.scheduleSave("Delete countdown");
    render();
  }
  function editCountdown(id, fields) {
    App.data.countdowns = App.data.countdowns.map((c) =>
      c.id === id ? { ...c, ...fields, updatedAt: new Date().toISOString() } : c
    );
    App.scheduleSave("Edit countdown");
    render();
  }

  function card(c, days) {
    const el = document.createElement("div");
    el.className = "cd-card" + (days < 0 ? " is-past" : days === 0 ? " is-today" : "");

    const top = document.createElement("div");
    top.className = "cd-card-top";
    const emoji = document.createElement("span");
    emoji.className = "cd-emoji";
    emoji.textContent = c.emoji || "\u2726";
    const title = document.createElement("span");
    title.className = "cd-card-title";
    title.textContent = c.title;
    top.append(emoji, title);

    const num = document.createElement("div");
    num.className = "cd-num";
    if (days > 0) num.textContent = days;
    else if (days === 0) num.textContent = "Today";
    else num.textContent = Math.abs(days);

    const unit = document.createElement("div");
    unit.className = "cd-unit";
    if (days > 0) unit.textContent = days === 1 ? "day to go" : "days to go";
    else if (days === 0) unit.textContent = "\u2728 it's today! \u2728";
    else unit.textContent = Math.abs(days) === 1 ? "day ago" : "days ago";

    const date = document.createElement("div");
    date.className = "cd-date";
    date.textContent = App.formatLong(c.date);

    const actions = document.createElement("div");
    actions.className = "cd-card-actions";
    const edit = document.createElement("button");
    edit.className = "icon-btn";
    edit.type = "button";
    edit.textContent = "\u270E";
    edit.title = "Edit";
    edit.setAttribute("aria-label", "Edit countdown");
    edit.addEventListener("click", () => beginEdit(el, c));
    const del = document.createElement("button");
    del.className = "icon-btn danger";
    del.type = "button";
    del.textContent = "\u2715";
    del.title = "Delete";
    del.setAttribute("aria-label", "Delete countdown");
    del.addEventListener("click", () => deleteCountdown(c.id));
    actions.append(edit, del);

    el.append(top, num, unit, date, actions);
    return el;
  }

  function beginEdit(el, c) {
    el.innerHTML = "";
    el.classList.add("editing");
    const t = document.createElement("input");
    t.className = "text-input";
    t.type = "text";
    t.value = c.title;
    t.maxLength = 80;
    const d = document.createElement("input");
    d.className = "text-input";
    d.type = "date";
    d.value = c.date;
    const row = document.createElement("div");
    row.className = "cd-edit-actions";
    const save = document.createElement("button");
    save.className = "btn btn-primary";
    save.type = "button";
    save.textContent = "Save";
    save.addEventListener("click", () => {
      const val = t.value.trim();
      if (val && d.value) editCountdown(c.id, { title: val, date: d.value });
      else render();
    });
    const cancel = document.createElement("button");
    cancel.className = "btn btn-ghost";
    cancel.type = "button";
    cancel.textContent = "Cancel";
    cancel.addEventListener("click", render);
    row.append(save, cancel);
    el.append(t, d, row);
    t.focus();
  }

  function render() {
    const today = App.todayKey();
    const withDays = (App.data.countdowns || [])
      .map((c) => ({ c, days: App.daysBetween(today, c.date) }))
      .sort((a, b) => a.days - b.days);

    const upcoming = withDays.filter((x) => x.days >= 0);
    const past = withDays.filter((x) => x.days < 0).reverse();

    const up = document.getElementById("cd-upcoming");
    const upEmpty = document.getElementById("cd-upcoming-empty");
    up.innerHTML = "";
    upEmpty.hidden = upcoming.length > 0;
    upcoming.forEach((x) => up.appendChild(card(x.c, x.days)));

    const pastCard = document.getElementById("cd-past-card");
    const pastWrap = document.getElementById("cd-past");
    pastWrap.innerHTML = "";
    pastCard.hidden = past.length === 0;
    past.forEach((x) => pastWrap.appendChild(card(x.c, x.days)));
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!titleInput.value.trim() || !dateInput.value) return;
    addCountdown(titleInput.value, dateInput.value, emojiSelect.value);
    titleInput.value = "";
    dateInput.value = "";
  });

  document.addEventListener("petal:synced", render);
  App.boot({ render });
})();
