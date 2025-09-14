chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'fetchAccount') {
    const url = `https://apilist.tronscanapi.com/api/account?address=${message.address}`;
    fetch(url)
      .then(resp => resp.json())
      .then(data => sendResponse({ success: true, data }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true; // async cevap
  }
});