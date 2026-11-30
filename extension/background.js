// Clicking the toolbar icon opens the runner page. The work runs in that page,
// not here: MV3 service workers are stopped after ~30 s idle, a tab is not.
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('run.html') });
});
