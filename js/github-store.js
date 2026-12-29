// GitHub-backed store for Petal Planner.
// Uses the GitHub Contents API to read/write a single JSON file in a private
// repo. The token lives only in localStorage and is sent only to api.github.com.
(function () {
  const cfg = window.PLANNER_CONFIG;
  const API = "https://api.github.com";

  // Cache of the latest known SHA for the data file, to satisfy the
  // Contents API's update requirement and avoid 409 conflicts.
  let shaCache = null;

  function getToken() {
    return localStorage.getItem(cfg.tokenKey) || "";
  }

  function setSession(token, login) {
    localStorage.setItem(cfg.tokenKey, token);
    localStorage.setItem(cfg.loginKey, login || "");
  }

  function clearSession() {
    localStorage.removeItem(cfg.tokenKey);
    localStorage.removeItem(cfg.loginKey);
    shaCache = null;
  }

  function getLogin() {
    return localStorage.getItem(cfg.loginKey) || "";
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
    const userRes = await fetch(`${API}/user`, { headers: headers(token) });
    if (userRes.status === 401) {
      throw new Error("That token was rejected. Double-check you copied it all.");
    }
    if (!userRes.ok) {
      throw new Error(`GitHub returned ${userRes.status} while checking the token.`);
    }
    const user = await userRes.json();

    const repoRes = await fetch(
      `${API}/repos/${cfg.owner}/${cfg.dataRepo}`,
      { headers: headers(token) }
    );
    if (repoRes.status === 404) {
      throw new Error(
        `Can't reach ${cfg.owner}/${cfg.dataRepo}. Make sure the token has access to that repo.`
      );
    }
    if (!repoRes.ok) {
      throw new Error(`GitHub returned ${repoRes.status} while checking repo access.`);
    }
    return user.login;
  }

  // Default empty database.
  function emptyData() {
    return { days: {} };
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
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== "object" || !parsed.days) {
        return emptyData();
      }
      return parsed;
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
