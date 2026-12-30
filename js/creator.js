(() => {
  "use strict";

  const cfg = window.WEDDING_CONFIG || {};
  const DEFAULT_NAME = (cfg.couple && cfg.couple.defaultGuestName) || "Quý Khách cùng người thương";
  const WISHES_KEY = "wedding_rsvp_wishes_ta_qn_2027";
  const qsInit = new URLSearchParams(window.location.search);
  let mode = ((qsInit.get("nha") || document.body.dataset.creatorSide || "trai").toLowerCase() === "gai") ? "gai" : "trai";

  function linksKey() {
    return mode === "gai" ? "wedding_created_links_nha_gai_2027" : "wedding_created_links_ta_qn_2027";
  }

  const sideTabs = document.querySelectorAll("[data-switch-side]");
  const kickerEl = document.getElementById("creator-kicker");
  const titleEl = document.getElementById("creator-title");
  const subEl = document.getElementById("creator-sub");
  const nameInput = document.getElementById("guest-name-input");
  const urlLabelEl = document.getElementById("generated-link-label");
  const previewEl = document.getElementById("preview-guest");
  const urlInput = document.getElementById("generated-link");
  const copyBtn = document.getElementById("copy-link-btn");
  const openBtn = document.getElementById("open-link-btn");
  const historyWrap = document.getElementById("history-wrap");
  const historyTitleEl = document.getElementById("history-title");
  const historyList = document.getElementById("history-list");
  const clearBtn = document.getElementById("clear-history-btn");
  const toastEl = document.getElementById("toast");

  const rsvpListEl = document.getElementById("creator-rsvp-list");
  const rsvpEmptyEl = document.getElementById("creator-rsvp-empty");
  const rsvpRefreshBtn = document.getElementById("rsvp-refresh-btn");
  const rsvpExportBtn = document.getElementById("rsvp-export-btn");
  const statTotal = document.getElementById("stat-total");
  const statTrai = document.getElementById("stat-trai");
  const statGai = document.getElementById("stat-gai");
  const statBoth = document.getElementById("stat-both");
  const statNo = document.getElementById("stat-no");
  const syncNote = document.getElementById("rsvp-sync-note");

  let toastTimer = null;
  let loadedWishes = [];

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove("is-visible"), 2400);
  }

  function escapeHtml(str) {
    const d = document.createElement("div");
    d.textContent = String(str || "");
    return d.innerHTML;
  }

  function buildInviteUrl(rawName) {
    const base = new URL("./", window.location.href);
    base.search = "";
    base.hash = "";
    const params = new URLSearchParams();
    if (mode === "gai") {
      params.set("nha", "gai");
    }
    const trimmed = (rawName || "").trim();
    if (trimmed) {
      params.set("Ten", trimmed);
    }
    const hashStr = params.toString();
    return hashStr ? `${base.toString()}#${hashStr}` : base.toString();
  }

  function loadJson(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    } catch (_e) {
      return [];
    }
  }

  function saveJson(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch (_e) {}
  }

  async function copyText(text, msg) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      showToast(msg);
    } catch (_e) {
      showToast("Vui lòng chọn và sao chép thủ công.");
    }
  }

  // ---------- Unified Side Switch (Instant, Zero Reload) ----------
  function applyModeUI() {
    const isGai = mode === "gai";
    document.body.dataset.creatorSide = mode;

    sideTabs.forEach((tab) => {
      const active = tab.dataset.switchSide === mode;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-pressed", String(active));
    });

    document.title = isGai
      ? "Tạo Link Mời Nhà Gái — Quỳnh Nga & Tuấn Anh"
      : "Tạo Link Mời Nhà Trai — Tuấn Anh & Quỳnh Nga";

    if (kickerEl) {
      kickerEl.textContent = isGai
        ? "QUỲNH NGA ♥ TUẤN ANH • 10 - 11.01.2027"
        : "TUẤN ANH ♥ QUỲNH NGA • 10 - 11.01.2027";
    }
    if (titleEl) {
      titleEl.textContent = isGai ? "Tạo Link Mời Nhà Gái" : "Tạo Link Mời Nhà Trai";
    }
    if (subEl) {
      subEl.innerHTML = isGai
        ? "Thứ tự hiển thị: <strong>Nhà Gái → Nhà Trai</strong> (Lễ Vu Quy). Link gửi khách ở chế độ <strong>chỉ xem</strong> và <strong>không hiện danh sách lời chúc</strong> của người khác."
        : "Thứ tự hiển thị: <strong>Nhà Trai → Nhà Gái</strong> (Lễ Thành Hôn). Link gửi khách ở chế độ <strong>chỉ xem</strong> và <strong>không hiện danh sách lời chúc</strong> của người khác.";
    }
    if (nameInput) {
      nameInput.placeholder = isGai
        ? "VD: Bạn Lan cùng người thương"
        : "VD: Bạn Nam cùng người thương";
    }
    if (urlLabelEl) {
      urlLabelEl.textContent = isGai
        ? "Link thiệp gửi khách Nhà Gái (chỉ xem)"
        : "Link thiệp gửi khách Nhà Trai (chỉ xem)";
    }
    if (historyTitleEl) {
      historyTitleEl.textContent = isGai
        ? "Link Nhà Gái đã tạo gần đây"
        : "Link Nhà Trai đã tạo gần đây";
    }

    updatePreview();
    renderHistory();
  }

  // ---------- Link Generator ----------
  function addToHistory(name) {
    const trimmed = (name || "").trim();
    if (!trimmed) return;
    const key = linksKey();
    const list = loadJson(key).filter((item) => item.name !== trimmed);
    list.unshift({ name: trimmed, url: buildInviteUrl(trimmed) });
    saveJson(key, list.slice(0, 60));
    renderHistory();
  }

  function renderHistory() {
    if (!historyWrap || !historyList) return;
    const list = loadJson(linksKey());
    if (!list.length) {
      historyWrap.hidden = true;
      return;
    }
    historyWrap.hidden = false;
    historyList.innerHTML = list.map((item, idx) => {
      const freshUrl = buildInviteUrl(item.name);
      return `
      <li class="history-item">
        <span class="history-name">${escapeHtml(item.name)}</span>
        <div class="history-item-btns">
          <button type="button" class="mini-btn" data-copy-idx="${idx}">Copy</button>
          <a class="mini-btn" href="${escapeHtml(freshUrl)}" target="_blank" rel="noopener noreferrer">Xem</a>
          <button type="button" class="mini-btn mini-btn-del" data-del-idx="${idx}" aria-label="Xóa">×</button>
        </div>
      </li>
    `;
    }).join("");
  }

  function updatePreview() {
    const val = nameInput.value.trim();
    const url = buildInviteUrl(val);
    previewEl.textContent = val || DEFAULT_NAME;
    urlInput.value = url;
    openBtn.href = url;
  }

  // ---------- Private RSVP & Wishes Viewer (Cô dâu & Chú rể only) ----------
  function formatTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  }

  function renderRsvpDashboard(entries) {
    loadedWishes = entries;
    let cTrai = 0;
    let cGai = 0;
    let cBoth = 0;
    let cNo = 0;

    entries.forEach((item) => {
      const a = String(item.attendance || "");
      if (a.includes("Cả 2")) cBoth += 1;
      else if (a.includes("Nhà trai")) cTrai += 1;
      else if (a.includes("Nhà gái")) cGai += 1;
      else if (a.toLowerCase().includes("không tham dự")) cNo += 1;
    });

    if (statTotal) statTotal.textContent = String(entries.length);
    if (statTrai) statTrai.textContent = String(cTrai);
    if (statGai) statGai.textContent = String(cGai);
    if (statBoth) statBoth.textContent = String(cBoth);
    if (statNo) statNo.textContent = String(cNo);

    if (!rsvpListEl || !rsvpEmptyEl) return;
    if (!entries.length) {
      rsvpListEl.innerHTML = "";
      rsvpEmptyEl.hidden = false;
      return;
    }

    rsvpEmptyEl.hidden = true;
    rsvpListEl.innerHTML = entries.map((item, idx) => `
      <li class="rsvp-entry-item">
        <div class="rsvp-entry-head">
          <div>
            <span class="rsvp-entry-name">${escapeHtml(item.name || "Ẩn danh")}</span>
            ${item.side ? `<span class="rsvp-side-pill">Khách ${escapeHtml(item.side)}</span>` : ""}
          </div>
          <div class="rsvp-entry-right">
            <span class="wish-badge">${escapeHtml(item.attendance || "")}</span>
            ${item._local ? `<button type="button" class="mini-btn mini-btn-del" data-del-wish="${idx}" title="Xóa phản hồi">×</button>` : ""}
          </div>
        </div>
        ${item.wish ? `<p class="rsvp-entry-wish">${escapeHtml(item.wish)}</p>` : `<p class="rsvp-entry-wish rsvp-no-wish">(Không kèm lời chúc)</p>`}
        ${item.createdAt ? `<span class="rsvp-entry-time">${escapeHtml(formatTime(item.createdAt))}</span>` : ""}
      </li>
    `).join("");
  }

  async function refreshRsvps() {
    const localEntries = loadJson(WISHES_KEY).map((e) => ({ ...e, _local: true }));
    const webhookUrl = (cfg.rsvpWebhookUrl || "").trim();

    if (webhookUrl) {
      try {
        const res = await fetch(webhookUrl, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          const remote = Array.isArray(data) ? data : (Array.isArray(data.items) ? data.items : []);
          const normalized = remote.map((e) => ({ ...e, _local: false }));
          if (syncNote) syncNote.textContent = "Đang đồng bộ trực tuyến từ Google Sheets / Webhook.";
          renderRsvpDashboard(normalized.length ? normalized : localEntries);
          return;
        }
      } catch (_err) {
        if (syncNote) syncNote.textContent = "Không tải được dữ liệu online — đang hiển thị dữ liệu lưu trên trình duyệt này.";
      }
    } else if (syncNote) {
      syncNote.textContent = "Hiện đang hiển thị xác nhận lưu trên trình duyệt này. Có thể gắn Google Sheets (rsvpWebhookUrl trong js/config.js) để gom phản hồi từ mọi điện thoại khách mời.";
    }

    renderRsvpDashboard(localEntries);
  }

  function exportCsv() {
    if (!loadedWishes.length) {
      showToast("Chưa có dữ liệu để xuất.");
      return;
    }
    const rows = [
      ["Tên khách", "Khách của", "Tham dự", "Lời chúc", "Thời gian"],
      ...loadedWishes.map((i) => [
        i.name || "",
        i.side || "",
        i.attendance || "",
        i.wish || "",
        formatTime(i.createdAt)
      ])
    ];
    const csv = "\uFEFF" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `xac-nhan-tham-du-tuan-anh-quynh-nga.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast("Đã xuất file CSV thành công!");
  }

  // ---------- Wire Events ----------
  sideTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const nextSide = tab.dataset.switchSide === "gai" ? "gai" : "trai";
      if (nextSide === mode) return;
      mode = nextSide;
      applyModeUI();
      showToast(mode === "gai" ? "Đã chuyển sang bản Nhà Gái (Cô dâu)" : "Đã chuyển sang bản Nhà Trai (Chú rể)");
    });
  });

  nameInput.addEventListener("input", updatePreview);

  copyBtn.addEventListener("click", () => {
    const val = nameInput.value.trim();
    const url = buildInviteUrl(val);
    copyText(url, val ? `Đã sao chép link mời cho "${val}"!` : "Đã sao chép link thiệp mời!");
    if (val) addToHistory(val);
  });

  openBtn.addEventListener("click", () => {
    const val = nameInput.value.trim();
    if (val) addToHistory(val);
  });

  if (historyList) {
    historyList.addEventListener("click", (e) => {
      const copyTarget = e.target.closest("[data-copy-idx]");
      if (copyTarget) {
        const item = loadJson(linksKey())[Number(copyTarget.dataset.copyIdx)];
        if (item) copyText(buildInviteUrl(item.name), `Đã sao chép link mời cho "${item.name}"!`);
        return;
      }
      const delTarget = e.target.closest("[data-del-idx]");
      if (delTarget) {
        const key = linksKey();
        const list = loadJson(key);
        list.splice(Number(delTarget.dataset.delIdx), 1);
        saveJson(key, list);
        renderHistory();
      }
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      saveJson(linksKey(), []);
      renderHistory();
      showToast("Đã xóa danh sách lịch sử.");
    });
  }

  if (rsvpListEl) {
    rsvpListEl.addEventListener("click", (e) => {
      const delBtn = e.target.closest("[data-del-wish]");
      if (!delBtn) return;
      const idx = Number(delBtn.dataset.delWish);
      const list = loadJson(WISHES_KEY);
      list.splice(idx, 1);
      saveJson(WISHES_KEY, list);
      refreshRsvps();
      showToast("Đã xóa phản hồi.");
    });
  }

  if (rsvpRefreshBtn) {
    rsvpRefreshBtn.addEventListener("click", () => {
      refreshRsvps();
      showToast("Đã làm mới danh sách lời chúc!");
    });
  }

  if (rsvpExportBtn) {
    rsvpExportBtn.addEventListener("click", exportCsv);
  }

  applyModeUI();
  refreshRsvps();
})();
