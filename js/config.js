// Petal Planner configuration.
// Edit these values if you fork the project to a different account or repo.
window.PLANNER_CONFIG = {
  // GitHub account that owns the private data repo.
  owner: "qhague",
  // Private repo where planner data is stored.
  dataRepo: "adelie-data",
  // Branch to read/write.
  branch: "main",
  // Path to the JSON "database" inside the data repo.
  dataPath: "data/planner.json",
  // localStorage keys.
  tokenKey: "petal-planner-token",
  loginKey: "petal-planner-login",

  // Google Calendar (two-way sync). Leave clientId empty to disable.
  // See README for how to create a Google OAuth Client ID.
  gcal: {
    // OAuth 2.0 Web Application Client ID from Google Cloud Console,
    // e.g. "1234567890-abc123.apps.googleusercontent.com".
    clientId: "",
    // Which calendar to sync with ("primary" is the user's main calendar).
    calendarId: "primary",
  },
};
