// Shared helpers for every Petal Planner page: auth/login boot, header + nav,
// date helpers, per-day counts, and debounced saving.
(function () {
  const Store = window.Store;

  // ---------- Service worker (PWA / app mode) ----------
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {
        /* offline support is optional; ignore registration failures */
      });
    });
  }

  // ---------- Date helpers ----------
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
  function todayKey() {
    return toKey(new Date());
  }
  function startOfWeek(d) {
    // Week starts on Sunday.
    const copy = new Date(d);
    copy.setDate(copy.getDate() - copy.getDay());
    copy.setHours(0, 0, 0, 0);
    return copy;
  }
  function formatLong(key) {
    return fromKey(key).toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }
  function daysBetween(fromKeyStr, toKeyStr) {
    const a = fromKey(fromKeyStr);
    const b = fromKey(toKeyStr);
    a.setHours(0, 0, 0, 0);
    b.setHours(0, 0, 0, 0);
    return Math.round((b - a) / 86400000);
  }
  function newId(prefix) {
    return (
      (prefix || "id") +
      Date.now().toString(36) +
      Math.random().toString(36).slice(2, 6)
    );
  }

  // ---------- Data accessors (operate on App.data) ----------
  function tasksFor(key) {
    return (App.data && App.data.days[key]) || [];
  }
  function setTasks(key, tasks) {
    if (!App.data.days) App.data.days = {};
    if (tasks.length) App.data.days[key] = tasks;
    else delete App.data.days[key];
  }
  function countsFor(key) {
    const tasks = tasksFor(key);
    const done = tasks.filter((t) => t.done).length;
    return { total: tasks.length, done, left: tasks.length - done };
  }
  // Carry any unfinished task from a past day forward to today. Completed tasks
  // stay on their original day as history. Runs on load, so a task left undone
  // at the end of a day shows up on the next day the app is opened. Returns true
  // if anything moved (so the caller can persist the change).
  function rolloverTasks() {
    if (!App.data || !App.data.days) return false;
    const today = todayKey();
    const carried = [];
    let moved = 0;
    // Oldest-first so carried tasks keep their relative order.
    Object.keys(App.data.days)
      .filter((k) => k < today)
      .sort()
      .forEach((k) => {
        const tasks = App.data.days[k];
        const keep = [];
        tasks.forEach((t) => {
          if (t.done) {
            keep.push(t);
          } else {
            moved++;
            carried.push({
              ...t,
              carriedFrom: t.carriedFrom || k,
              updatedAt: new Date().toISOString(),
            });
          }
        });
        if (keep.length) App.data.days[k] = keep;
        else delete App.data.days[k];
      });
    if (!moved) return false;
    const todays = App.data.days[today] || [];
    // Overdue tasks sit at the top of today's list.
    App.data.days[today] = carried.concat(todays);
    return true;
  }

  function globalStats() {
    let total = 0;
    let done = 0;
    const days = (App.data && App.data.days) || {};
    Object.keys(days).forEach((k) => {
      days[k].forEach((t) => {
        total++;
        if (t.done) done++;
      });
    });
    return { total, done, left: total - done, days: Object.keys(days).length };
  }

  // ---------- Save (debounced) ----------
  let saveTimer = null;
  function setSaveStatus(state, msg) {
    const el = document.getElementById("save-status");
    if (!el) return;
    el.classList.remove("is-saving", "is-error");
    if (state === "saving") {
      el.textContent = "Saving...";
      el.classList.add("is-saving");
    } else if (state === "saved") {
      el.textContent = "Saved \u2713";
    } else if (state === "error") {
      el.textContent = msg || "Save failed";
      el.classList.add("is-error");
    } else {
      el.textContent = "";
    }
  }
  function scheduleSave(message) {
    setSaveStatus("saving");
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => doSave(message), 500);
  }
  async function doSave(message) {
    try {
      await Store.save(App.data, message || "Update planner");
      setSaveStatus("saved");
      if (window.GCal && window.GCal.isConnected && window.GCal.isConnected()) {
        // Opportunistic background push after local save (best effort).
        window.GCal.autoPush && window.GCal.autoPush();
      }
    } catch (err) {
      setSaveStatus("error", err.message);
    }
  }

  // ---------- Header / nav ----------
  function wireHeader() {
    const signout = document.getElementById("signout-button");
    if (signout) {
      signout.addEventListener("click", () => {
        Store.clearSession();
        location.replace("index.html");
      });
    }
    const badge = document.getElementById("user-badge");
    if (badge) badge.textContent = "@" + Store.getLogin();

    // Highlight the active nav link by filename.
    const here = (location.pathname.split("/").pop() || "index.html") || "index.html";
    document.querySelectorAll("[data-nav]").forEach((a) => {
      const target = a.getAttribute("href");
      if (
        target === here ||
        (here === "" && target === "index.html") ||
        (here === "index.html" && target === "index.html")
      ) {
        a.classList.add("is-active");
      }
    });
  }

  // ---------- Boot ----------
  // options: { isLoginHost: bool, render: fn(data), onLogin: fn }
  async function boot(options) {
    const opts = options || {};
    wireHeader();

    if (!Store.isSignedIn()) {
      if (opts.isLoginHost) {
        showLogin(opts);
        return;
      }
      location.replace("index.html");
      return;
    }

    await loadAndRender(opts);
  }

  async function loadAndRender(opts) {
    const badge = document.getElementById("user-badge");
    if (badge) badge.textContent = "@" + Store.getLogin();
    showApp();
    setSaveStatus("saving");
    const status = document.getElementById("save-status");
    if (status) status.textContent = "Loading...";
    try {
      App.data = await Store.load();
      setSaveStatus("");
    } catch (err) {
      App.data = Store.emptyData();
      setSaveStatus("error", err.message);
    }
    // Shift any unfinished tasks from past days onto today, then persist.
    if (rolloverTasks()) scheduleSave("Carry over unfinished tasks");
    if (window.GCal && window.GCal.init) window.GCal.init();
    if (window.StudyTimer && window.StudyTimer.paintBackground) {
      window.StudyTimer.paintBackground();
    }
    if (opts.render) opts.render(App.data);
  }

  // ---------- Login screen (only on the login host page) ----------
  function showLogin(opts) {
    const login = document.getElementById("login-screen");
    const app = document.getElementById("app-screen");
    if (login) login.hidden = false;
    if (app) app.hidden = true;

    const form = document.getElementById("login-form");
    const input = document.getElementById("token-input");
    const button = document.getElementById("login-button");
    const error = document.getElementById("login-error");
    if (!form) return;

    function showError(msg) {
      if (!error) return;
      error.textContent = msg;
      error.hidden = false;
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const token = input.value.trim();
      if (!token) {
        showError("Paste your GitHub token first, then press Sign in.");
        input.focus();
        return;
      }
      if (error) error.hidden = true;
      button.disabled = true;
      button.textContent = "Signing in...";
      try {
        const login2 = await Store.verifyToken(token);
        Store.setSession(token, login2);
        input.value = "";
        await loadAndRender(opts);
      } catch (err) {
        showError(err.message);
      } finally {
        button.disabled = false;
        button.textContent = "Sign in";
      }
    });
  }

  function showApp() {
    const login = document.getElementById("login-screen");
    const app = document.getElementById("app-screen");
    if (login) login.hidden = true;
    if (app) app.hidden = false;
  }

  // ---------- Expose ----------
  window.App = {
    data: null,
    boot,
    reload: loadAndRender,
    // date helpers
    toKey,
    fromKey,
    shiftKey,
    todayKey,
    startOfWeek,
    formatLong,
    daysBetween,
    newId,
    // data helpers
    tasksFor,
    setTasks,
    rolloverTasks,
    countsFor,
    globalStats,
    // save
    scheduleSave,
    setSaveStatus,
  };
})();
