chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === "create_csv") {
    const items = msg.data || [];

    const headers = ["samAccountName", "Title", "Department"];
    const rows = items.map(t => [
      csvEscape(t.userId),
      csvEscape(t.jobTitle),
      csvEscape(t.department)
    ]);

    const csv = [headers.join(","), ...rows.map(r => r.join(","))].join("\r\n");

    // Convert to Data URL (MV3-compatible)
    const csvData =
      "data:text/csv;base64," +
      btoa(unescape(encodeURIComponent(csv)));

    chrome.downloads.download({
      url: csvData,
      filename: "servicenow_tasks.csv"
    });
  }
});

function csvEscape(val) {
  if (!val) return "";
  val = String(val).replace(/"/g, '""');
  if (val.includes(",") || val.includes("\n")) {
    return `"${val}"`;
  }
  return val;
}
