// The toolbar icon opens the backup dashboard as a full tab (not a popup: a popup
// closes when you click away, and a backup runs for hours). If the dashboard is
// already open, it is focused instead of opening a second copy.
chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('run.html');
  const [tab] = await chrome.tabs.query({ url: `${url}*` });
  if (tab) {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url });
  }
});
