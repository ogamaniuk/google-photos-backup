// Runs inside photos.google.com. Used only when the extension page can't use the
// Google session directly: it makes the same-origin request and hands back text.
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type === 'ping') { reply('pong'); return; }
  if (msg?.type !== 'fetch' || !msg.url.startsWith('https://photos.google.com/')) return;
  fetch(msg.url, { credentials: 'include', ...msg.init })
    .then(async (r) => reply({ ok: r.ok, status: r.status, text: await r.text() }))
    .catch((e) => reply({ error: String(e) }));
  return true; // async reply
});
