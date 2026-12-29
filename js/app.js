// Petal Planner UI logic: login, day navigation, and task CRUD.
(function () {
  const Store = window.Store;

  // --- State ---
  let data = Store.emptyData();
  let selectedKey = toKey(new Date());
  let saveTimer = null;

  // --- Element refs ---
  const loginScreen = document.getElementById("login-screen");
  const appScreen = document.getElementById("app-screen");
  const loginForm = document.getElementById("login-form");
  const tokenInput = document.getElementById("token-input");
  const loginButton = document.getElementById("login-button");
  const loginError = document.getElementById("login-error");

  const saveStatus = document.getElementById("save-status");
  const userBadge = document.getElementById("user-badge");
  const signoutButton = document.getElementById("signout-button");

  const prevDayBtn = document.getElementById("prev-day");
  const nextDayBtn = document.getElementById("next-day");
  const todayBtn = document.getElementById("today-button");
  const selectedDateEl = document.getElementById("selected-date");
  const dayStrip = document.getElementById("day-strip");

  const addForm = document.getElementById("add-form");
  const taskInput = document.getElementById("task-input");
  const taskList = document.getElementById("task-list");
  const emptyState = document.getElementById("empty-state");

  // --- Date helpers ---
  function toKey(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function fromKey(key) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function shiftKey(key, deltaDays) {
    const d = fromKey(key);
    d.setDate(d.getDate() + deltaDays);
    return toKey(d);
  }

  function formatLong(key) {
    return fromKey(key).toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }

  // --- Task helpers ---
  function tasksFor(key) {
    return data.days[key] || [];
  }

  function setTasks(key, tasks) {
    if (tasks.length) data.days[key] = tasks;
    else delete data.days[key];
  }

  function newId() {
    return "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  // --- Save (debounced) ---
  function scheduleSave(message) {
    setSaveStatus("saving");
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => doSave(message), 500);
  }

  async function doSave(message) {
    try {
      await Store.save(data, message || "Update planner");
      setSaveStatus("saved");
    } catch (err) {
      // Show the error but keep the session; the user can retry without losing work.
      setSaveStatus("error", err.message);
    }
  }

  function setSaveStatus(state, msg) {
    saveStatus.classList.remove("is-saving", "is-error");
    if (state === "saving") {
      saveStatus.textContent = "Saving...";
      saveStatus.classList.add("is-saving");
    } else if (state === "saved") {
      saveStatus.textContent = "Saved \u2713";
    } else if (state === "error") {
      saveStatus.textContent = msg || "Save failed";
      saveStatus.classList.add("is-error");
    } else {
      saveStatus.textContent = "";
    }
  }

  // --- Rendering ---
  function render() {
    selectedDateEl.textContent = formatLong(selectedKey);
    renderDayStrip();
    renderTasks();
  }

  function renderDayStrip() {
    dayStrip.innerHTML = "";
    const todayKey = toKey(new Date());
    // Show 3 days before through 3 days after the selected day.
    for (let i = -3; i <= 3; i++) {
      const key = shiftKey(selectedKey, i);
      const d = fromKey(key);
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "day-chip";
      if (key === selectedKey) chip.classList.add("is-active");
      if (key === todayKey) chip.classList.add("is-today");

      const dow = document.createElement("span");
      dow.className = "chip-dow";
      dow.textContent = d.toLocaleDateString(undefined, { weekday: "short" });

      const dayNum = document.createElement("span");
      dayNum.className = "chip-day";
      dayNum.textContent = d.getDate();

      const count = document.createElement("span");
      count.className = "chip-count";
      const n = tasksFor(key).length;
      count.textContent = n ? `${n} task${n > 1 ? "s" : ""}` : "\u00A0";

      chip.append(dow, dayNum, count);
      chip.addEventListener("click", () => {
        selectedKey = key;
        render();
      });
      dayStrip.appendChild(chip);
    }
  }

  function renderTasks() {
    taskList.innerHTML = "";
    const tasks = tasksFor(selectedKey);
    emptyState.hidden = tasks.length > 0;
    // Restore the friendly empty-state text (showLoadError may have replaced it).
    emptyState.textContent = "Nothing planned yet. Add your first task! \u2661";

    tasks.forEach((task) => {
      const li = document.createElement("li");
      li.className = "task-item";
      if (task.done) li.classList.add("is-done");

      const check = document.createElement("input");
      check.type = "checkbox";
      check.className = "task-check";
      check.checked = !!task.done;
      check.setAttribute("aria-label", "Mark done");
      check.addEventListener("change", () => toggleTask(task.id, check.checked));

      const text = document.createElement("span");
      text.className = "task-text";
      text.textContent = task.text;

      const actions = document.createElement("div");
      actions.className = "task-actions";

      const editBtn = document.createElement("button");
      editBtn.className = "icon-btn";
      editBtn.type = "button";
      editBtn.title = "Edit";
      editBtn.setAttribute("aria-label", "Edit task");
      editBtn.textContent = "\u270E";
      editBtn.addEventListener("click", () => beginEdit(li, task));

      const delBtn = document.createElement("button");
      delBtn.className = "icon-btn danger";
      delBtn.type = "button";
      delBtn.title = "Delete";
      delBtn.setAttribute("aria-label", "Delete task");
      delBtn.textContent = "\u2715";
      delBtn.addEventListener("click", () => deleteTask(task.id));

      actions.append(editBtn, delBtn);
      li.append(check, text, actions);
      taskList.appendChild(li);
    });
  }

  function beginEdit(li, task) {
    li.innerHTML = "";
    const input = document.createElement("input");
    input.className = "task-edit-input";
    input.type = "text";
    input.value = task.text;
    input.maxLength = 200;

    const actions = document.createElement("div");
    actions.className = "task-actions";

    const saveBtn = document.createElement("button");
    saveBtn.className = "icon-btn";
    saveBtn.type = "button";
    saveBtn.title = "Save";
    saveBtn.setAttribute("aria-label", "Save edit");
    saveBtn.textContent = "\u2713";

    const cancelBtn = document.createElement("button");
    cancelBtn.className = "icon-btn danger";
    cancelBtn.type = "button";
    cancelBtn.title = "Cancel";
    cancelBtn.setAttribute("aria-label", "Cancel edit");
    cancelBtn.textContent = "\u2715";

    function commit() {
      const val = input.value.trim();
      if (val) {
        editTask(task.id, val);
      } else {
        renderTasks();
      }
    }

    saveBtn.addEventListener("click", commit);
    cancelBtn.addEventListener("click", renderTasks);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") commit();
      if (e.key === "Escape") renderTasks();
    });

    actions.append(saveBtn, cancelBtn);
    li.append(input, actions);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }

  // --- Mutations ---
  function addTask(textValue) {
    const text = textValue.trim();
    if (!text) return;
    const tasks = tasksFor(selectedKey).slice();
    tasks.push({ id: newId(), text, done: false });
    setTasks(selectedKey, tasks);
    render();
    scheduleSave(`Add task on ${selectedKey}`);
  }

  function toggleTask(id, done) {
    const tasks = tasksFor(selectedKey).map((t) =>
      t.id === id ? { ...t, done } : t
    );
    setTasks(selectedKey, tasks);
    render();
    scheduleSave(`Update task on ${selectedKey}`);
  }

  function editTask(id, text) {
    const tasks = tasksFor(selectedKey).map((t) =>
      t.id === id ? { ...t, text } : t
    );
    setTasks(selectedKey, tasks);
    render();
    scheduleSave(`Edit task on ${selectedKey}`);
  }

  function deleteTask(id) {
    const tasks = tasksFor(selectedKey).filter((t) => t.id !== id);
    setTasks(selectedKey, tasks);
    render();
    scheduleSave(`Delete task on ${selectedKey}`);
  }

  // --- Auth flow ---
  async function handleLogin(e) {
    e.preventDefault();
    const token = tokenInput.value.trim();
    if (!token) {
      showLoginError("Paste your GitHub token first, then press Sign in.");
      tokenInput.focus();
      return;
    }
    hideLoginError();
    loginButton.disabled = true;
    loginButton.textContent = "Signing in...";
    try {
      const login = await Store.verifyToken(token);
      Store.setSession(token, login);
      tokenInput.value = "";
      await enterApp();
    } catch (err) {
      showLoginError(err.message);
    } finally {
      loginButton.disabled = false;
      loginButton.textContent = "Sign in";
    }
  }

  function showLoginError(msg) {
    loginError.textContent = msg;
    loginError.hidden = false;
  }
  function hideLoginError() {
    loginError.hidden = true;
  }

  function signOut() {
    Store.clearSession();
    data = Store.emptyData();
    appScreen.hidden = true;
    loginScreen.hidden = false;
    setSaveStatus("");
  }

  async function enterApp() {
    loginScreen.hidden = true;
    appScreen.hidden = false;
    userBadge.textContent = "@" + Store.getLogin();
    selectedKey = toKey(new Date());
    setSaveStatus("saving");
    saveStatus.textContent = "Loading...";
    try {
      data = await Store.load();
      setSaveStatus("");
      render();
    } catch (err) {
      // Stay on the app screen and show the real error instead of silently
      // bouncing back to the login page.
      data = Store.emptyData();
      setSaveStatus("error", "Couldn't load");
      render();
      showLoadError(err.message);
    }
  }

  function showLoadError(message) {
    emptyState.hidden = false;
    emptyState.innerHTML = "";
    const msg = document.createElement("div");
    msg.textContent = message;
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "btn btn-primary";
    retry.style.marginTop = "0.75rem";
    retry.textContent = "Try again";
    retry.addEventListener("click", enterApp);
    emptyState.append(msg, retry);
  }

  // --- Wire up events ---
  loginForm.addEventListener("submit", handleLogin);
  signoutButton.addEventListener("click", signOut);

  prevDayBtn.addEventListener("click", () => {
    selectedKey = shiftKey(selectedKey, -1);
    render();
  });
  nextDayBtn.addEventListener("click", () => {
    selectedKey = shiftKey(selectedKey, 1);
    render();
  });
  todayBtn.addEventListener("click", () => {
    selectedKey = toKey(new Date());
    render();
  });

  addForm.addEventListener("submit", (e) => {
    e.preventDefault();
    addTask(taskInput.value);
    taskInput.value = "";
    taskInput.focus();
  });

  // --- Boot ---
  if (Store.isSignedIn()) {
    enterApp();
  } else {
    loginScreen.hidden = false;
  }
})();
