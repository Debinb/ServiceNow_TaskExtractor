// ===== Utility =====
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
const POLL = 100;
const TIMEOUT = 3500;

function log(...a) { console.log("[SN-EXT]", ...a); }

function isSysId(v) {
    return /^[0-9a-f]{32}$/i.test((v || "").trim());
}

function css(s) {
    return CSS.escape ? CSS.escape(s) : s.replace(/[^\w]/g, "\\$&");
}

// ===== Close preview (popover or modal) =====
function closePreview() {
    const selectors = [
        ".popover .icon-close",
        ".popover .btn.icon-close",
        ".now-modal .icon-close",
        "div.modal .icon-close",
        "div[role='dialog'] .icon-close",
        ".modal-header .btn-close"
    ];
    for (const sel of selectors) {
        const btn = document.querySelector(sel);
        if (btn) {
            try { btn.click(); } catch(e){}
            log("Closed preview:", sel);
        }
    }
}

// ===== Find preview container =====
function getAllPreviewContainers() {
    const sels = [
        ".popover",
        ".sn-popover",
        ".sn-panel",
        ".now-modal",
        "div.modal",
        "div[role='dialog']"
    ];
    const out = [];
    for (const s of sels) {
        document.querySelectorAll(s).forEach(e => out.push(e));
    }
    return [...new Set(out)];
}

// extract task header number, works for modal + popover
function getTaskNumber(container) {
    try {
        const a = container.querySelector("a.formlink, a.linked.formlink");
        if (a) return a.textContent.trim();
        const txt = container.textContent || "";
        const m = txt.match(/TASK\d+/i);
        if (m) return m[0];
    } catch(e){}
    return "";
}

// ===== Wait for preview (modal or popover) =====
async function waitForPreview(taskNum) {
    const start = Date.now();

    while (Date.now() - start < TIMEOUT) {
        const containers = getAllPreviewContainers();
        for (const c of containers) {
            const foundNum = getTaskNumber(c);
            const hasData =
                c.querySelector("input[id^='sys_display']") ||
                c.querySelector(".sc_variable_editor");

            if (foundNum === taskNum || hasData) {
                log("Preview detected for", taskNum, "container:", c.className);
                return c;
            }
        }
        await sleep(POLL);
    }
    log("Timed out waiting for preview for:", taskNum);
    return null;
}

// ===== Extractors =====
function extractUserId(pop) {
    const selectors = [
        "#sys_readonly\\.sc_task\\.request_item\\.u_userid",
        "#sc_task\\.request_item\\.u_userid",
        "a[href*='sys_user.do']"
    ];
    for (const sel of selectors) {
        const el = pop.querySelector(sel);
        if (el) {
            if (el.tagName === "A") return el.textContent.trim();
            if (el.value) return el.value.trim();
            if (el.getAttribute("value")) return el.getAttribute("value").trim();
        }
    }
    return "";
}

function extractJobTitle(pop) {
    const a = pop.querySelector("#sc_task\\.request_item\\.u_job_title_label");
    if (a && a.value) return a.value.trim();

    const b = pop.querySelector("#sys_display\\.sc_task\\.request_item\\.u_job_title");
    if (b && (b.value || b.getAttribute("value")))
        return (b.value || b.getAttribute("value")).trim();

    return "";
}

function extractDept(pop) {
    const labels = [...pop.querySelectorAll("label.sc_editor_label")]
        .filter(l => l.textContent.trim() === "Department");

    if (labels.length >= 2) {
        const target = labels[1];
        const container = target.closest(".sc_variable_editor") || target.parentElement;

        if (container) {
            const input = container.querySelector("input[id^='sys_display.ni']");
            if (input) return input.value.trim();
        }
    }

    // fallback
    const any = pop.querySelector("input[id^='sys_display.ni']");
    if (any) return any.value.trim();

    return "";
}

// ===== Main extraction for each row =====
async function extractRow(row) {
    const taskNum = row.querySelector("a.formlink")?.textContent.trim() || "";
    log("Extracting row:", taskNum);

    const previewBtn = row.querySelector("a.list_popup, a.icon-info, a[aria-label*='Preview']");
    if (!previewBtn) {
        log("No preview button for", taskNum);
        return null;
    }

    closePreview();
    await sleep(150);

    try { previewBtn.click(); } catch(e) {}

    const pop = await waitForPreview(taskNum);
    if (!pop) {
        log("No preview container for", taskNum);
        return null;
    }

    let userId = extractUserId(pop);
    let jobTitle = extractJobTitle(pop);
    let department = extractDept(pop);

    // Clean sys_id if captured by accident
    if (isSysId(userId)) userId = "";
    if (isSysId(jobTitle)) jobTitle = "";
    if (isSysId(department)) department = "";

    closePreview();

    log("Extracted", { taskNum, userId, jobTitle, department });
    return { userId, jobTitle, department };
}

// ===== Message Handler =====
chrome.runtime.onMessage.addListener(async (msg) => {
    if (msg.action !== "extract_selected_tasks") return;

    const checks = [
        ...document.querySelectorAll('input[name="check_task"]:checked'),
        ...document.querySelectorAll('input[data-type="list2_checkbox"]:checked')
    ];

    const rows = checks.map(cb => cb.closest("tr"));
    if (!rows.length) {
        alert("No tasks selected.");
        return;
    }

    const results = [];
    for (const row of rows) {
        const r = await extractRow(row);
        results.push(r || { userId: "", jobTitle: "", department: "" });
        await sleep(100);
    }

    chrome.runtime.sendMessage({ action: "create_csv", data: results });
});
