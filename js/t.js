// Clean up credentials left in browser storage by the retired publishing flow.
// All writes now use the authenticated server functions.
try { localStorage.removeItem('rlfc_gh_token'); } catch (_) {}
delete window.RLFC_TOKEN;
