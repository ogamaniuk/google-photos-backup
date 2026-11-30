// Timers for the backup engine. Browsers throttle timers in background tabs
// (after ~5 min hidden, to about once a minute); a dedicated worker's timers
// are not throttled that way, so pauses between items stay as set.
self.onmessage = (e) => {
  const { id, ms } = e.data;
  setTimeout(() => self.postMessage(id), ms);
};
