chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== 'bnx-worklet') return;
  fetch(chrome.runtime.getURL('src/voice-worklet.js'))
    .then((response) => (response.ok ? response.text() : ''))
    .then((source) => sendResponse({ source }))
    .catch(() => sendResponse({ source: '' }));
  return true;
});
