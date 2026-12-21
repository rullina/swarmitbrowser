"use strict";

// Read the current opt-in and name together. A stale identity.js must never
// authorize a reply after a rename, an archive operation or a settings change.
installNameAnswer(async () => {
  const reply = await chrome.runtime.sendMessage({type:"polka_profile"});
  return reply?.ok && reply.profile?.nameAnswer === true ? reply.profile.name : null;
});
