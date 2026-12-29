// GitHub-backed store for Petal Planner.
// Uses the GitHub Contents API to read/write a single JSON file in a private
// repo. The token lives only in localStorage and is sent only to api.github.com.
(function () {
  const cfg = window.PLANNER_CONFIG;
  const API = "https://api.github.com";

  // Cache of the latest known SHA for the data file, to satisfy the
  // Contents API's update requirement and avoid 409 conflicts.
  let shaCache = null;

  // In-memory session, so the tab keeps working even if the browser blocks or
  // silently drops localStorage writes (private modes, storage partitioning).
  let sessionToken = "";
  let sessionLogin = "";

  function safeGet(key) {
    try {
      return localStorage.getItem(key) || "";
    } catch (e) {
      return "";
    }
  }
  function safeSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      /* ignore: in-memory session still works for this tab */
    }
  }
  function safeRemove(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      /* ignore */
    }
  }

  function getToken() {
    return sessionToken || safeGet(cfg.tokenKey);
  }

  function setSession(token, login) {
    sessionToken = token || "";
    sessionLogin = login || "";
    safeSet(cfg.tokenKey, sessionToken);
    safeSet(cfg.loginKey, sessionLogin);
  }

  function clearSession() {
    sessionToken = "";
    sessionLogin = "";
    safeRemove(cfg.tokenKey);
    safeRemove(cfg.loginKey);
    shaCache = null;
  }

  function getLogin() {
    return sessionLogin || safeGet(cfg.loginKey);
  }

  function isSignedIn() {
    return !!getToken();
  }

  function headers(token) {
    return {
      Authorization: "Bearer " + (token || getToken()),
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    };
  }

  // Unicode-safe base64 helpers.
  function encodeBase64(str) {
    return btoa(unescape(encodeURIComponent(str)));
  }
  function decodeBase64(b64) {
    return decodeURIComponent(escape(atob(b64.replace(/\n/g, ""))));
  }

  const contentsUrl = () =>
    `${API}/repos/${cfg.owner}/${cfg.dataRepo}/contents/${cfg.dataPath}`;

  // Verify a token: confirm identity and access to the data repo.
  async function verifyToken(token) {
    // The repo check is the real gate: a fine-grained token scoped to the
    // data repo can read this even with no account ("user") permissions.
    let repoRes;
    try {
      repoRes = await fetch(`${API}/repos/${cfg.owner}/${cfg.dataRepo}`, {
        headers: headers(token),
      });
    } catch (e) {
      throw new Error("Couldn't reach GitHub. Check your internet connection.");
    }

    if (repoRes.status === 401) {
      throw new Error("That token was rejected. Regenerate it and copy the whole value.");
    }
    if (repoRes.status === 403) {
      throw new Error(
        `Token can't access ${cfg.owner}/${cfg.dataRepo}. It needs Contents (read/write) on that repo.`
      );
    }
    if (repoRes.status === 404) {
      throw new Error(
        `Can't find ${cfg.owner}/${cfg.dataRepo}. Make sure the token lists that exact repo under Repository access.`
      );
    }
    if (!repoRes.ok) {
      throw new Error(`GitHub returned ${repoRes.status} while checking repo access.`);
    }

    // Prefer the repo owner for the badge; fall back to GET /user only if the
    // token happens to allow it. Never fail sign-in just because /user errors.
    let login = cfg.owner;
    try {
      const userRes = await fetch(`${API}/user`, { headers: headers(token) });
      if (userRes.ok) {
        const user = await userRes.json();
        if (user && user.login) login = user.login;
      }
    } catch (e) {
      /* ignore: /user is optional */
    }
    return login;
  }

  // Default empty database.
  function emptyData() {
    return { days: {}, countdowns: [], study: { daily: {}, running: null } };
  }

  // Ensure a loaded object has every expected top-level field.
  function normalize(obj) {
    const data = obj && typeof obj === "object" ? obj : {};
    if (!data.days || typeof data.days !== "object") data.days = {};
    if (!Array.isArray(data.countdowns)) data.countdowns = [];
    if (!data.study || typeof data.study !== "object") data.study = {};
    if (!data.study.daily || typeof data.study.daily !== "object") data.study.daily = {};
    if (!data.study.running) data.study.running = null;
    return data;
  }

  // Load the JSON database. Returns parsed object (empty if file missing).
  async function load() {
    const res = await fetch(contentsUrl() + `?ref=${cfg.branch}`, {
      headers: headers(),
      cache: "no-store",
    });

    if (res.status === 404) {
      shaCache = null;
      return emptyData();
    }
    if (res.status === 401) {
      throw new Error("Session expired. Please sign in again.");
    }
    if (!res.ok) {
      throw new Error(`Failed to load data (${res.status}).`);
    }

    const payload = await res.json();
    shaCache = payload.sha;
    try {
      const text = decodeBase64(payload.content || "");
      return normalize(JSON.parse(text));
    } catch (e) {
      return emptyData();
    }
  }

  // Save the JSON database. Retries once on a 409 by refreshing the SHA.
  async function save(data, message) {
    const body = {
      message: message || "Update planner",
      content: encodeBase64(JSON.stringify(data, null, 2) + "\n"),
      branch: cfg.branch,
    };
    if (shaCache) body.sha = shaCache;

    let res = await fetch(contentsUrl(), {
      method: "PUT",
      headers: headers(),
      body: JSON.stringify(body),
    });

    // Conflict: our SHA is stale. Refresh and retry once.
    if (res.status === 409 || res.status === 422) {
      await refreshSha();
      if (shaCache) body.sha = shaCache;
      else delete body.sha;
      res = await fetch(contentsUrl(), {
        method: "PUT",
        headers: headers(),
        body: JSON.stringify(body),
      });
    }

    if (res.status === 401) {
      throw new Error("Session expired. Please sign in again.");
    }
    if (!res.ok) {
      throw new Error(`Failed to save (${res.status}).`);
    }

    const payload = await res.json();
    if (payload.content && payload.content.sha) {
      shaCache = payload.content.sha;
    }
    return payload;
  }

  async function refreshSha() {
    try {
      const res = await fetch(contentsUrl() + `?ref=${cfg.branch}`, {
        headers: headers(),
        cache: "no-store",
      });
      if (res.ok) {
        const payload = await res.json();
        shaCache = payload.sha;
      } else if (res.status === 404) {
        shaCache = null;
      }
    } catch (e) {
      /* ignore; save will surface the error */
    }
  }

  window.Store = {
    getToken,
    getLogin,
    setSession,
    clearSession,
    isSignedIn,
    verifyToken,
    load,
    save,
    emptyData,
  };
})();
