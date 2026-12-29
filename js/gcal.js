// Two-way Google Calendar sync for Petal Planner.
//
// Runs entirely in the browser using Google Identity Services (GIS) for OAuth
// (no client secret, no backend). It maps planner tasks and countdowns to
// all-day Google Calendar events, tagged with private extended properties so
// the app only ever touches events it created.
//
// Requires a Google OAuth Web Client ID in config.js (PLANNER_CONFIG.gcal).
// Until that is set, this module stays dormant and shows setup instructions.
(function () {
  const cfg = (window.PLANNER_CONFIG && window.PLANNER_CONFIG.gcal) || {};
  const CAL = cfg.calendarId || "primary";
  const SCOPE = "https://www.googleapis.com/auth/calendar.events";
  const GIS_SRC = "https://accounts.google.com/gsi/client";
  const APIBASE = "https://www.googleapis.com/calendar/v3";

  let tokenClient = null;
  let accessToken = "";
  let tokenExpiry = 0;
  let gisReady = false;
  let autoPushTimer = null;

  const isConfigured = () => !!cfg.clientId;
  const isConnected = () => !!accessToken && Date.now() < tokenExpiry - 60000;

  // ---------- Script + token client ----------
  function loadGis() {
    return new Promise((resolve, reject) => {
      if (window.google && window.google.accounts) return resolve();
      const s = document.createElement("script");
      s.src = GIS_SRC;
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Could not load Google sign-in."));
      document.head.appendChild(s);
    });
  }

  async function ensureTokenClient() {
    if (tokenClient) return;
    await loadGis();
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: cfg.clientId,
      scope: SCOPE,
      callback: () => {}, // replaced per request
    });
    gisReady = true;
  }

  function requestToken(interactive) {
    return new Promise(async (resolve, reject) => {
      try {
        await ensureTokenClient();
      } catch (e) {
        return reject(e);
      }
      tokenClient.callback = (resp) => {
        if (resp && resp.access_token) {
          accessToken = resp.access_token;
          tokenExpiry = Date.now() + (resp.expires_in || 3600) * 1000;
          resolve(accessToken);
        } else {
          reject(new Error((resp && resp.error) || "Authorization failed."));
        }
      };
      try {
        tokenClient.requestAccessToken({ prompt: interactive ? "consent" : "" });
      } catch (e) {
        reject(e);
      }
    });
  }

  async function ensureToken() {
    if (isConnected()) return accessToken;
    return requestToken(!accessToken);
  }

  // ---------- Calendar REST helpers ----------
  async function api(path, options) {
    const token = await ensureToken();
    const res = await fetch(APIBASE + path, {
      ...options,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        ...(options && options.headers),
      },
    });
    if (res.status === 401) {
      accessToken = "";
      throw new Error("Google session expired. Click Connect again.");
    }
    if (!res.ok) {
      let detail = res.status;
      try {
        const body = await res.json();
        detail = (body.error && body.error.message) || res.status;
      } catch (e) {
        /* ignore */
      }
      throw new Error("Google Calendar error: " + detail);
    }
    if (res.status === 204) return null;
    return res.json();
  }

  const enc = encodeURIComponent;

  // All-day events use an exclusive end date, so end = start + 1 day.
  function nextDay(key) {
    const [y, m, d] = key.split("-").map(Number);
    const dt = new Date(y, m - 1, d + 1);
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const dd = String(dt.getDate()).padStart(2, "0");
    return `${dt.getFullYear()}-${mm}-${dd}`;
  }

  function eventForTask(task, dayKey) {
    return {
      summary: (task.done ? "\u2713 " : "") + task.text,
      start: { date: dayKey },
      end: { date: nextDay(dayKey) },
      extendedProperties: {
        private: {
          petalApp: "1",
          petalType: "task",
          petalId: task.id,
          petalDay: dayKey,
          petalDone: task.done ? "1" : "0",
        },
      },
    };
  }

  function eventForCountdown(cd) {
    return {
      summary: "\u2726 " + cd.title,
      start: { date: cd.date },
      end: { date: nextDay(cd.date) },
      extendedProperties: {
        private: { petalApp: "1", petalType: "countdown", petalId: cd.id },
      },
    };
  }

  async function createEvent(body) {
    return api(`/calendars/${enc(CAL)}/events`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  }
  async function updateEvent(id, body) {
    return api(`/calendars/${enc(CAL)}/events/${enc(id)}`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  }

  async function listPetalEvents() {
    const now = new Date();
    const timeMin = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();
    const timeMax = new Date(now.getFullYear() + 1, now.getMonth(), 1).toISOString();
    const path =
      `/calendars/${enc(CAL)}/events?singleEvents=true&maxResults=2500` +
      `&privateExtendedProperty=${enc("petalApp=1")}` +
      `&timeMin=${enc(timeMin)}&timeMax=${enc(timeMax)}`;
    const data = await api(path, { method: "GET" });
    return (data && data.items) || [];
  }

  // List external (non-petal) events in a date range, for read-only display.
  async function listEvents(timeMinISO, timeMaxISO) {
    if (!isConnected()) return [];
    const path =
      `/calendars/${enc(CAL)}/events?singleEvents=true&orderBy=startTime&maxResults=250` +
      `&timeMin=${enc(timeMinISO)}&timeMax=${enc(timeMaxISO)}`;
    try {
      const data = await api(path, { method: "GET" });
      return ((data && data.items) || []).filter((ev) => {
        const p = ev.extendedProperties && ev.extendedProperties.private;
        return !(p && p.petalApp === "1"); // only external events
      });
    } catch (e) {
      return [];
    }
  }

  // ---------- Two-way sync ----------
  async function syncNow() {
    if (!isConfigured()) throw new Error("Google Calendar is not configured yet.");
    await ensureToken();
    setStatus("Syncing...");

    const data = window.App && window.App.data;
    if (!data) throw new Error("No planner data loaded.");

    const remote = await listPetalEvents();
    const byPetalId = {};
    remote.forEach((ev) => {
      const p = (ev.extendedProperties && ev.extendedProperties.private) || {};
      if (p.petalId) byPetalId[p.petalId] = ev;
    });

    const seen = {};

    // Push local tasks -> calendar (create/update), pull remote edits back.
    for (const dayKey of Object.keys(data.days)) {
      for (const task of data.days[dayKey]) {
        seen[task.id] = true;
        const ev = byPetalId[task.id];
        if (!ev) {
          const created = await createEvent(eventForTask(task, dayKey));
          task.gcalEventId = created.id;
          task.gcalSyncedAt = new Date().toISOString();
        } else {
          const remoteUpdated = Date.parse(ev.updated || 0);
          const localSynced = Date.parse(task.gcalSyncedAt || 0);
          const remoteNewer = remoteUpdated > localSynced + 1000;
          if (remoteNewer) {
            // Pull remote edits into the task.
            const p = (ev.extendedProperties && ev.extendedProperties.private) || {};
            const summary = (ev.summary || "").replace(/^\u2713\s*/, "");
            task.text = summary || task.text;
            task.done = p.petalDone === "1" || /^\u2713/.test(ev.summary || "");
          } else {
            // Push local edits to the event.
            await updateEvent(ev.id, eventForTask(task, dayKey));
          }
          task.gcalEventId = ev.id;
          task.gcalSyncedAt = new Date().toISOString();
        }
      }
    }

    // Push countdowns.
    for (const cd of data.countdowns) {
      seen[cd.id] = true;
      const ev = byPetalId[cd.id];
      if (!ev) {
        const created = await createEvent(eventForCountdown(cd));
        cd.gcalEventId = created.id;
        cd.gcalSyncedAt = new Date().toISOString();
      } else {
        await updateEvent(ev.id, eventForCountdown(cd));
        cd.gcalEventId = ev.id;
        cd.gcalSyncedAt = new Date().toISOString();
      }
    }

    // Import remote petal events created elsewhere (not seen locally).
    remote.forEach((ev) => {
      const p = (ev.extendedProperties && ev.extendedProperties.private) || {};
      if (!p.petalId || seen[p.petalId]) return;
      if (p.petalType === "task" && p.petalDay) {
        const list = data.days[p.petalDay] || (data.days[p.petalDay] = []);
        list.push({
          id: p.petalId,
          text: (ev.summary || "").replace(/^\u2713\s*/, ""),
          done: p.petalDone === "1",
          gcalEventId: ev.id,
          gcalSyncedAt: new Date().toISOString(),
        });
      } else if (p.petalType === "countdown") {
        data.countdowns.push({
          id: p.petalId,
          title: (ev.summary || "").replace(/^\u2726\s*/, ""),
          date: (ev.start && ev.start.date) || window.App.todayKey(),
          gcalEventId: ev.id,
          gcalSyncedAt: new Date().toISOString(),
        });
      }
    });

    await window.Store.save(data, "Sync with Google Calendar");
    setStatus("Synced \u2713 " + new Date().toLocaleTimeString());
    document.dispatchEvent(new CustomEvent("petal:synced"));
  }

  function autoPush() {
    if (!isConnected() || !isConfigured()) return;
    if (autoPushTimer) clearTimeout(autoPushTimer);
    autoPushTimer = setTimeout(() => {
      syncNow().catch(() => setStatus("Sync failed"));
    }, 1500);
  }

  // ---------- UI ----------
  function setStatus(text) {
    const el = document.getElementById("gcal-status");
    if (el) el.textContent = text;
  }

  function render() {
    const host = document.getElementById("gcal-panel");
    if (!host) return;
    host.innerHTML = "";

    const title = document.createElement("h3");
    title.className = "gcal-title";
    title.textContent = "Google Calendar";
    host.appendChild(title);

    if (!isConfigured()) {
      const p = document.createElement("p");
      p.className = "gcal-note";
      p.innerHTML =
        "Not set up yet. Add a Google OAuth Client ID in <code>js/config.js</code> " +
        "(see the README) to enable two-way sync.";
      host.appendChild(p);
      return;
    }

    const status = document.createElement("span");
    status.id = "gcal-status";
    status.className = "gcal-status";
    status.textContent = isConnected() ? "Connected" : "Not connected";

    const connectBtn = document.createElement("button");
    connectBtn.type = "button";
    connectBtn.className = "btn btn-ghost";
    connectBtn.textContent = isConnected() ? "Reconnect" : "Connect";
    connectBtn.addEventListener("click", async () => {
      try {
        await requestToken(true);
        setStatus("Connected");
        render();
      } catch (e) {
        setStatus(e.message);
      }
    });

    const syncBtn = document.createElement("button");
    syncBtn.type = "button";
    syncBtn.className = "btn btn-primary";
    syncBtn.textContent = "Sync now";
    syncBtn.addEventListener("click", async () => {
      syncBtn.disabled = true;
      try {
        await syncNow();
      } catch (e) {
        setStatus(e.message);
      } finally {
        syncBtn.disabled = false;
      }
    });

    const row = document.createElement("div");
    row.className = "gcal-row";
    row.append(connectBtn, syncBtn, status);
    host.appendChild(row);
  }

  function init() {
    render();
  }

  window.GCal = {
    init,
    isConfigured,
    isConnected,
    syncNow,
    autoPush,
    listEvents,
  };
})();
