document.getElementById("extract").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab) return alert("No active tab found.");

  chrome.tabs.sendMessage(tab.id, { action: "extract_selected_tasks" }, () => {
    if (chrome.runtime.lastError) {
      alert("Extension could not reach the page. Make sure you're on a ServiceNow Task List.");
      console.error(chrome.runtime.lastError);
    }
  });
});