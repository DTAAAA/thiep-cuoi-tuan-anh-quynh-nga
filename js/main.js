(() => {
  "use strict";

  const cfg = window.WEDDING_CONFIG;
  if (!cfg) return;

  const STORAGE_KEY_WISHES = "wedding_rsvp_wishes_ta_qn_2027";
  const qs = new URLSearchParams(window.location.search);
  const rawHash = (window.location.hash || "").replace(/^#/, "");
  const hs = rawHash.includes("=") ? new URLSearchParams(rawHash) : new URLSearchParams();
  const initialGuest = (qs.get("Ten") || qs.get("ten") || hs.get("Ten") || hs.get("ten") || "").trim();
  const isBrideVersion = (qs.get("nha") || qs.get("side") || hs.get("nha") || hs.get("side") || "").toLowerCase() === "gai";

  let currentGuestName = initialGuest || cfg.couple.defaultGuestName;
  let hasCustomGuestName = Boolean(initialGuest);
  let lightboxIndex = 0;
  let toastTimer = null;

  // ---------- Audio Manager (Native HTML5 <audio> "Váy Cưới" -> Web Audio Piano fallback on error) ----------
  const musicCfg = cfg.music || {
    title: "Váy Cưới - Kai Đinh x ERIK",
    shortTitle: "Váy Cưới",
    audioUrl: "assets/audio/vay-cuoi.mp3?v=20261229d",
    customMusicUrl: cfg.customMusicUrl || "assets/audio/vay-cuoi.mp3?v=20261229d"
  };

  const musicState = {
    playing: false,
    mode: "none", // "mp3" | "piano"
    audioReady: false,
    audioListenersBound: false,
    ctx: null,
    audioEl: null,
    chordTimer: null,
    noteSpawnTimer: null,
    chordIdx: 0
  };

  // Soft romantic fallback piano arpeggios (used only if MP3 fails to load)
  const CHORD_PROGRESSION = [
    [261.63, 329.63, 392.0, 493.88],
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 392.0]
  ];

  function playSoftPianoNote(freq, delay, duration) {
    if (!musicState.ctx || !musicState.playing || musicState.mode !== "piano") return;
    const now = musicState.ctx.currentTime + delay;
    const osc = musicState.ctx.createOscillator();
    const oscOver = musicState.ctx.createOscillator();
    const gain = musicState.ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    oscOver.type = "sine";
    oscOver.frequency.setValueAtTime(freq * 2, now);

    const overGain = musicState.ctx.createGain();
    overGain.gain.setValueAtTime(0.015, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    oscOver.connect(overGain);
    overGain.connect(gain);
    gain.connect(musicState.ctx.destination);

    osc.start(now);
    oscOver.start(now);
    osc.stop(now + duration + 0.05);
    oscOver.stop(now + duration + 0.05);
  }

  function scheduleChordLoop() {
    if (!musicState.playing || !musicState.ctx || musicState.mode !== "piano") return;
    const chord = CHORD_PROGRESSION[musicState.chordIdx % CHORD_PROGRESSION.length];
    chord.forEach((freq, i) => playSoftPianoNote(freq, i * 0.42, 2.8));
    playSoftPianoNote(chord[3] * 2, 1.35, 2.2);
    musicState.chordIdx += 1;
    musicState.chordTimer = window.setTimeout(scheduleChordLoop, 2800);
  }

  function startPianoFallback() {
    musicState.mode = "piano";
    musicState.playing = true;
    updateMusicUI();
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!musicState.ctx) musicState.ctx = new AudioCtx();
      if (musicState.ctx.state === "suspended") musicState.ctx.resume().catch(() => {});
      if (musicState.chordTimer) window.clearTimeout(musicState.chordTimer);
      scheduleChordLoop();
    } catch (_err) {
      // Blocked audio context
    }
    startNoteSpawner();
  }

  function startNoteSpawner() {
    if (!musicState.noteSpawnTimer) {
      musicState.noteSpawnTimer = window.setInterval(spawnMusicNote, 950);
    }
    spawnMusicNote();
  }

  function stopNoteSpawner() {
    if (musicState.noteSpawnTimer) {
      window.clearInterval(musicState.noteSpawnTimer);
      musicState.noteSpawnTimer = null;
    }
  }

  function spawnMusicNote() {
    const layer = document.getElementById("music-notes-layer");
    if (!layer || !musicState.playing) return;
    const symbols = ["♪", "♫", "♬", "♩"];
    const note = document.createElement("span");
    note.className = "floating-note";
    note.textContent = symbols[Math.floor(Math.random() * symbols.length)];
    note.style.left = `${8 + Math.random() * 34}px`;
    layer.appendChild(note);
    window.setTimeout(() => note.remove(), 2900);
  }

  function updateMusicUI() {
    const btn = document.getElementById("toggle-music");
    const label = document.getElementById("music-track-label");
    if (btn) {
      btn.classList.toggle("is-playing", musicState.playing);
      btn.setAttribute("aria-pressed", String(musicState.playing));
    }
    if (label) {
      label.classList.toggle("is-paused", !musicState.playing);
      const fullSpan = label.querySelector(".track-full");
      const shortSpan = label.querySelector(".track-short");
      if (fullSpan && shortSpan) {
        if (musicState.playing) {
          fullSpan.textContent = musicState.mode === "piano" ? "Giai điệu piano" : (musicCfg.title || "Váy Cưới - Kai Đinh x ERIK");
          shortSpan.textContent = musicState.mode === "piano" ? "Nhạc nền" : (musicCfg.shortTitle || "Váy Cưới");
        } else {
          fullSpan.textContent = "Đã tạm dừng • Váy Cưới";
          shortSpan.textContent = "Đã tắt nhạc";
        }
      }
    }
  }

  function updateMusicLabelHint(fullText, shortText) {
    const btn = document.getElementById("toggle-music");
    const label = document.getElementById("music-track-label");
    if (btn) {
      btn.classList.toggle("is-playing", false);
      btn.setAttribute("aria-pressed", "false");
    }
    if (label) {
      label.classList.add("is-paused");
      const fullSpan = label.querySelector(".track-full");
      const shortSpan = label.querySelector(".track-short");
      if (fullSpan) fullSpan.textContent = fullText;
      if (shortSpan) shortSpan.textContent = shortText;
    }
  }

  function getConfiguredAudioUrl() {
    return musicCfg.audioUrl || musicCfg.customMusicUrl || cfg.customMusicUrl || "";
  }

  function initAudioPlayer() {
    const mp3Url = getConfiguredAudioUrl();
    let audioEl = musicState.audioEl || document.getElementById("bg-audio");

    if (!audioEl && mp3Url) {
      audioEl = new Audio(mp3Url);
      audioEl.id = "bg-audio";
      audioEl.preload = "auto";
    }

    if (!audioEl) return null;

    audioEl.loop = true;
    audioEl.volume = 0.7;
    audioEl.setAttribute("playsinline", "");

    if (mp3Url) {
      const sourceEl = audioEl.querySelector("source");
      const currentAttrSrc = sourceEl ? (sourceEl.getAttribute("src") || "") : (audioEl.getAttribute("src") || "");
      if (currentAttrSrc !== mp3Url) {
        if (sourceEl) {
          sourceEl.setAttribute("src", mp3Url);
        } else {
          audioEl.src = mp3Url;
        }
        audioEl.load();
      }
    }

    if (!musicState.audioListenersBound) {
      const handlePlaying = () => {
        musicState.mode = "mp3";
        musicState.playing = true;
        updateMusicUI();
        startNoteSpawner();
      };

      audioEl.addEventListener("play", handlePlaying);
      audioEl.addEventListener("playing", handlePlaying);
      audioEl.addEventListener("pause", () => {
        if (musicState.mode === "mp3") {
          musicState.playing = false;
          updateMusicUI();
          stopNoteSpawner();
        }
      });
      audioEl.addEventListener("error", () => {
        if (musicState.playing && audioEl.error) {
          console.warn("Audio element failed to load MP3, falling back to piano:", audioEl.error);
          startPianoFallback();
        }
      });

      musicState.audioListenersBound = true;
    }

    musicState.audioEl = audioEl;
    musicState.audioReady = true;
    return audioEl;
  }

  // Expose read-only music diagnostic status
  window.__getMusicStatus = () => {
    const a = musicState.audioEl;
    return {
      playing: musicState.playing,
      mode: musicState.mode,
      src: a ? (a.currentSrc || a.src) : null,
      paused: a ? a.paused : null,
      readyState: a ? a.readyState : null,
      currentTime: a ? a.currentTime : null,
      duration: a && Number.isFinite(a.duration) ? a.duration : null,
      error: a && a.error ? a.error.code : null
    };
  };

  function startMusic() {
    const audioEl = initAudioPlayer();
    if (audioEl && getConfiguredAudioUrl()) {
      musicState.mode = "mp3";
      musicState.playing = true;
      updateMusicUI();
      startNoteSpawner();

      let playPromise;
      try {
        // Must be called synchronously inside the click/tap gesture for iOS Safari/Zalo/Messenger
        playPromise = audioEl.play();
      } catch (_err) {
        if (audioEl.error) {
          startPianoFallback();
        } else {
          musicState.playing = false;
          stopNoteSpawner();
          updateMusicLabelHint("Bấm để nghe • Váy Cưới", "Bấm nghe nhạc");
        }
        return;
      }

      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          if (audioEl.error) {
            startPianoFallback();
          } else {
            musicState.playing = false;
            stopNoteSpawner();
            updateMusicLabelHint("Bấm để nghe • Váy Cưới", "Bấm nghe nhạc");
          }
        });
      }
      return;
    }

    startPianoFallback();
  }

  function stopMusic() {
    musicState.playing = false;
    if (musicState.audioEl) {
      musicState.audioEl.pause();
    }
    if (musicState.chordTimer) {
      window.clearTimeout(musicState.chordTimer);
      musicState.chordTimer = null;
    }
    updateMusicUI();
    stopNoteSpawner();
  }

  function toggleMusic() {
    if (musicState.playing) {
      stopMusic();
    } else {
      startMusic();
    }
  }

  // ---------- Toast ----------
  function showToast(message) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.classList.remove("is-visible"), 2600);
  }

  // ---------- Guest Name Sync & Invite Link Generator ----------
  function applyGuestName(rawName, isUserEntered = true) {
    const cleaned = (rawName || "").trim();
    if (cleaned) {
      currentGuestName = cleaned;
      hasCustomGuestName = true;
    } else {
      currentGuestName = cfg.couple.defaultGuestName;
      hasCustomGuestName = false;
    }

    const openingDisplay = document.getElementById("opening-guest-display");
    const inviteDisplay = document.getElementById("invite-guest-name");
    const rsvpName = document.getElementById("rsvp-name");
    const linkPreview = document.getElementById("link-preview-name");
    const urlOut = document.getElementById("generated-url-output");

    if (openingDisplay) openingDisplay.textContent = currentGuestName;
    if (inviteDisplay) inviteDisplay.textContent = currentGuestName;
    if (linkPreview) linkPreview.textContent = currentGuestName;
    if (urlOut) urlOut.value = buildInviteUrl(hasCustomGuestName ? currentGuestName : "");

    if (isUserEntered && rsvpName && !rsvpName.value.trim() && hasCustomGuestName) {
      rsvpName.value = currentGuestName;
    }
  }

  function buildInviteUrl(guestName) {
    const url = new URL("./", window.location.href);
    url.search = "";
    url.hash = "";
    const params = new URLSearchParams();
    if (isBrideVersion) {
      params.set("nha", "gai");
    }
    if (guestName && guestName.trim()) {
      params.set("Ten", guestName.trim());
    }
    const hashStr = params.toString();
    return hashStr ? `${url.toString()}#${hashStr}` : url.toString();
  }

  async function copyText(text, successMsg) {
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
      showToast(successMsg);
    } catch (_err) {
      showToast("Không thể sao chép tự động, vui lòng chọn thủ công.");
    }
  }

  // ---------- Populate Static & Dynamic Sections ----------
  function applyBrideVersionLayout() {
    if (!isBrideVersion) return;

    document.title = `Thiệp Mời Cưới — ${cfg.couple.brideShort} & ${cfg.couple.groomShort} (${cfg.couple.weddingDateDisplay})`;

    const noticeHeading = document.querySelector("#section-families .section-heading-burgundy");
    if (noticeHeading) noticeHeading.innerHTML = "TRÂN TRỌNG THÔNG BÁO <br />LỄ VU QUY";

    // Hero & Nav & Signature & Footer names
    const heroGroom = document.getElementById("hero-groom-name");
    const heroBride = document.getElementById("hero-bride-name");
    if (heroGroom && heroBride) {
      heroGroom.textContent = cfg.couple.brideShort;
      heroBride.textContent = cfg.couple.groomShort;
    }

    const navBrand = document.querySelector(".desktop-nav-brand");
    if (navBrand) navBrand.innerHTML = `${cfg.couple.brideShort} <span class="footer-heart">♥</span> ${cfg.couple.groomShort}`;

    const tySign = document.querySelector(".thankyou-sign");
    if (tySign) tySign.textContent = `— ${cfg.couple.brideShort} & ${cfg.couple.groomShort} —`;

    const footerCouple = document.querySelector(".footer-couple");
    if (footerCouple) footerCouple.innerHTML = `${cfg.couple.brideShort} <span class="footer-heart">♥</span> ${cfg.couple.groomShort} • ${cfg.couple.weddingDateDisplay}`;

    // Swap 2-column Families Grid (NHÀ GÁI left | NHÀ TRAI right) & keep reveal directions aligned
    const famGrid = document.querySelector(".families-grid");
    if (famGrid && famGrid.children.length === 2) {
      famGrid.appendChild(famGrid.children[0]);
      famGrid.children[0].classList.remove("reveal-right");
      famGrid.children[0].classList.add("reveal-left");
      famGrid.children[1].classList.remove("reveal-left");
      famGrid.children[1].classList.add("reveal-right");
    }

    // Swap Couple Heart Row (Cô Dâu left | Chú Rể right) & keep reveal directions aligned
    const heartRow = document.querySelector(".couple-heart-row");
    if (heartRow && heartRow.children.length === 3) {
      const first = heartRow.children[0];
      const heart = heartRow.children[1];
      const last = heartRow.children[2];
      heartRow.appendChild(last);
      heartRow.appendChild(heart);
      heartRow.appendChild(first);
      heartRow.children[0].classList.remove("reveal-right");
      heartRow.children[0].classList.add("reveal-left");
      heartRow.children[2].classList.remove("reveal-left");
      heartRow.children[2].classList.add("reveal-right");
    }

    // Swap Events Dual Grid (NHÀ GÁI left/top | NHÀ TRAI right/bottom)
    const eventsGrid = document.querySelector(".events-dual-grid");
    const groomCol = document.querySelector(".events-side-groom");
    const brideCol = document.querySelector(".events-side-bride");
    const divider = document.querySelector(".mobile-only-divider");
    if (eventsGrid && groomCol && brideCol) {
      eventsGrid.innerHTML = "";
      eventsGrid.appendChild(brideCol);
      if (divider) eventsGrid.appendChild(divider);
      eventsGrid.appendChild(groomCol);
    }

    // Swap Gifts Grid (Nhà gái left | Nhà trai right) & keep reveal directions aligned
    const giftsGrid = document.querySelector(".gifts-grid");
    if (giftsGrid && giftsGrid.children.length === 2) {
      giftsGrid.appendChild(giftsGrid.children[0]);
      giftsGrid.children[0].classList.remove("reveal-right");
      giftsGrid.children[0].classList.add("reveal-left");
      giftsGrid.children[0].style.removeProperty("--reveal-delay");
      giftsGrid.children[1].classList.remove("reveal-left");
      giftsGrid.children[1].classList.add("reveal-right");
      giftsGrid.children[1].style.setProperty("--reveal-delay", "0.12s");
    }
  }

  function populateConfig() {
    document.getElementById("opening-date").textContent = cfg.couple.weddingDateDisplay;
    document.getElementById("hero-groom-name").textContent = cfg.couple.groomShort;
    document.getElementById("hero-bride-name").textContent = cfg.couple.brideShort;
    document.getElementById("love-quote").textContent = cfg.couple.quote;
    document.getElementById("family-groom-name").textContent = cfg.couple.groomShort;
    document.getElementById("family-bride-name").textContent = cfg.couple.brideShort;

    const gt = cfg.families.nhaTrai;
    document.getElementById("groom-family-title").textContent = gt.title;
    document.getElementById("groom-father").textContent = gt.father;
    document.getElementById("groom-mother").textContent = gt.mother;
    document.getElementById("groom-address").textContent = gt.address;

    const gg = cfg.families.nhaGai;
    document.getElementById("bride-family-title").textContent = gg.title;
    document.getElementById("bride-father").textContent = gg.father;
    document.getElementById("bride-mother").textContent = gg.mother;
    document.getElementById("bride-address").textContent = gg.address;

    renderEvents("bride-events-container", cfg.events.bride, isBrideVersion ? "reveal-left" : "reveal-right");
    renderEvents("groom-events-container", cfg.events.groom, isBrideVersion ? "reveal-right" : "reveal-left");
    renderVenues();
    renderCalendar();
    renderAlbum();
    applyBrideVersionLayout();

    applyGuestName(initialGuest, true);
  }

  function renderEvents(containerId, list, directionClass = "") {
    const container = document.getElementById(containerId);
    if (!container) return;

    const ringSvg = `
      <svg class="event-ring-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
        <circle cx="9.5" cy="13.5" r="5"></circle>
        <circle cx="15" cy="11.5" r="5"></circle>
        <path d="M13.5 6.5l1.5-2 1.5 2-1.5 1.2z" fill="currentColor"></path>
      </svg>`;

    container.innerHTML = list.map((ev, idx) => `
      <article class="event-block reveal${directionClass ? ` ${directionClass}` : ""}" style="--reveal-delay: ${(idx * 0.14).toFixed(2)}s">
        <div class="event-title-row">
          ${ev.hasAccent ? ringSvg : ""}
          <h3 class="event-title">${ev.title}</h3>
          ${ev.hasAccent ? ringSvg : ""}
        </div>
        <p class="event-weekday">${ev.weekday}</p>
        <div class="event-date-row">
          <span class="event-time">${ev.time}</span>
          <span class="event-day-wrap"><span class="event-day">${ev.day}</span></span>
          <span class="event-year">${ev.year}</span>
        </div>
        <p class="event-month">${ev.monthLabel}</p>
        <p class="event-lunar">${ev.lunarDate}</p>
      </article>
    `).join("");
  }

  function renderVenues() {
    const container = document.getElementById("venues-container");
    if (!container) return;

    const venues = isBrideVersion
      ? [cfg.families.nhaGai, cfg.families.nhaTrai]
      : [cfg.families.nhaTrai, cfg.families.nhaGai];
    container.innerHTML = venues.map((v, idx) => `
      <article class="venue-card reveal ${idx === 0 ? "reveal-left" : "reveal-right"}" style="--reveal-delay: ${(idx * 0.12).toFixed(2)}s">
        <h3 class="venue-heading">${v.venueHeading}</h3>
        <p class="venue-subname">${v.venueName}</p>
        <p class="venue-address">${v.address}</p>
        <div class="venue-map-wrap">
          <iframe
            class="venue-map-iframe"
            src="${v.mapEmbed}"
            title="Bản đồ ${v.venueName}"
            loading="lazy"
            referrerpolicy="no-referrer-when-downgrade"
            allowfullscreen></iframe>
        </div>
        <a href="${v.mapUrl}" target="_blank" rel="noopener noreferrer" class="btn-map-directions">Xem chỉ đường</a>
      </article>
    `).join("");
  }

  function renderCalendar() {
    const daysEl = document.getElementById("calendar-days");
    if (!daysEl) return;

    const { year, month, monthLabel, highlightDays } = cfg.calendar;
    document.getElementById("calendar-month-label").textContent = monthLabel;
    document.getElementById("calendar-year-label").textContent = String(year);

    const firstDayJs = new Date(year, month - 1, 1).getDay(); // 0=Sun..6=Sat
    const monBasedOffset = (firstDayJs + 6) % 7; // 0=Mon..6=Sun
    const totalDays = new Date(year, month, 0).getDate();

    const heartSvg = `
      <svg class="cal-heart-ring" viewBox="0 0 64 58" fill="none" aria-hidden="true">
        <path d="M32 53C29 50 7 35 7 19.5C7 11.2 13.5 5 21.3 5C26 5 29.8 7.4 32 10.8C34.2 7.4 38 5 42.7 5C50.5 5 57 11.2 57 19.5C57 35 35 50 32 53Z"
              stroke="#d41414" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;

    const cells = [];
    for (let i = 0; i < monBasedOffset; i += 1) {
      cells.push(`<span class="cal-day" aria-hidden="true"></span>`);
    }
    for (let d = 1; d <= totalDays; d += 1) {
      const label = String(d).padStart(2, "0");
      const isHighlight = highlightDays.includes(d);
      cells.push(
        `<span class="cal-day${isHighlight ? " is-highlight" : ""}">${isHighlight ? heartSvg : ""}<span>${label}</span></span>`
      );
    }
    daysEl.innerHTML = cells.join("");
  }

  function renderAlbum() {
    const grid = document.getElementById("album-grid");
    if (!grid) return;

    const indices = Array.isArray(cfg.albumPhotoIndices) && cfg.albumPhotoIndices.length
      ? cfg.albumPhotoIndices
      : cfg.photos.map((_p, i) => i);

    grid.innerHTML = indices.map((photoIdx, pos) => {
      const photo = cfg.photos[photoIdx];
      if (!photo) return "";
      return `
      <button type="button" class="album-tile reveal" style="--reveal-delay: ${(pos * 0.085).toFixed(3)}s" data-photo-index="${photoIdx}" aria-label="Xem ảnh ${pos + 1}: ${photo.alt}">
        <img src="${photo.src}" alt="${photo.alt}" loading="lazy" />
      </button>`;
    }).join("");
  }

  // ---------- Countdown Timer ----------
  function startCountdown() {
    const targetMs = new Date(cfg.couple.countdownTargetISO).getTime();
    const elD = document.getElementById("cd-days");
    const elH = document.getElementById("cd-hours");
    const elM = document.getElementById("cd-minutes");
    const elS = document.getElementById("cd-seconds");

    function tick() {
      const diff = Math.max(0, targetMs - Date.now());
      const days = Math.floor(diff / 86400000);
      const hours = Math.floor((diff % 86400000) / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);

      elD.textContent = String(days).padStart(2, "0");
      elH.textContent = String(hours).padStart(2, "0");
      elM.textContent = String(mins).padStart(2, "0");
      elS.textContent = String(secs).padStart(2, "0");
    }

    tick();
    window.setInterval(tick, 1000);
  }

  // ---------- RSVP & Wishes ----------
  function loadWishes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_WISHES);
      return raw ? JSON.parse(raw) : [];
    } catch (_err) {
      return [];
    }
  }

  function saveWish(entry) {
    const list = loadWishes();
    list.unshift(entry);
    try {
      localStorage.setItem(STORAGE_KEY_WISHES, JSON.stringify(list.slice(0, 200)));
    } catch (_err) {
      // Storage full/disabled
    }
  }

  function renderWishes() {
    // Intentionally hidden on guest-facing invitation (only visible on private creator pages)
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = String(str || "");
    return div.innerHTML;
  }

  // ---------- Modals ----------
  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = true;
    const qrModal = document.getElementById("qr-modal");
    const linkModal = document.getElementById("link-modal");
    const lbModal = document.getElementById("lightbox-modal");
    if (
      (!qrModal || qrModal.hidden) &&
      (!linkModal || linkModal.hidden) &&
      (!lbModal || lbModal.hidden)
    ) {
      document.body.style.overflow = "";
      window.dispatchEvent(new CustomEvent("wedding:modal-closed"));
    }
  }

  function openGiftModal(side) {
    const gift = cfg.gifts[side];
    if (!gift) return;
    document.getElementById("qr-modal-title").textContent = gift.modalTitle;
    document.getElementById("qr-modal-img").src = gift.qrImage;
    document.getElementById("qr-modal-img").alt = `Mã QR ${gift.modalTitle} - ${gift.accountName}`;
    document.getElementById("qr-modal-name").textContent = gift.accountName;
    document.getElementById("qr-modal-stk").textContent = gift.accountNumber;
    document.getElementById("qr-modal-bank").textContent = gift.bank;

    const dlBtn = document.getElementById("download-qr-btn");
    dlBtn.href = gift.qrImage;
    dlBtn.setAttribute("download", gift.downloadName);

    const copyBtn = document.getElementById("copy-stk-btn");
    copyBtn.dataset.stk = gift.accountNumber;

    openModal("qr-modal");
  }

  function openLinkModal() {
    const input = document.getElementById("link-guest-input");
    const preview = document.getElementById("link-preview-name");
    const out = document.getElementById("generated-url-output");
    input.value = hasCustomGuestName ? currentGuestName : "";
    preview.textContent = input.value.trim() || cfg.couple.defaultGuestName;
    out.value = buildInviteUrl(input.value.trim());
    openModal("link-modal");
  }

  // ---------- Lightbox ----------
  function showLightboxAt(index) {
    const total = cfg.photos.length;
    lightboxIndex = (index + total) % total;
    const photo = cfg.photos[lightboxIndex];
    const img = document.getElementById("lightbox-img");
    img.src = photo.src;
    img.alt = photo.alt;
    document.getElementById("lightbox-counter").textContent = `${lightboxIndex + 1} / ${total}`;
    openModal("lightbox-modal");
  }

  // ---------- Scroll Reveal (Stronger + Bi-Directional Hysteresis Replay) ----------
  function initScrollReveal() {
    const targets = document.querySelectorAll(".reveal");
    const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced || !("IntersectionObserver" in window)) {
      targets.forEach((el) => {
        el.classList.add("is-visible");
        if (el.classList.contains("reveal-triptych")) el.classList.add("is-settled");
      });
      return;
    }

    const showObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        el.classList.add("is-visible");
        if (el.classList.contains("reveal-triptych")) {
          window.clearTimeout(el._settleTimer);
          el._settleTimer = window.setTimeout(() => {
            el.classList.add("is-settled");
          }, 1150);
        }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -24px 0px" });

    // Only reset once element is >90px outside the viewport so edges never flicker
    const resetObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) return;
        const el = entry.target;
        el.classList.remove("is-visible");
        if (el.classList.contains("reveal-triptych")) {
          window.clearTimeout(el._settleTimer);
          el.classList.remove("is-settled");
          el.querySelectorAll(".triptych-panel").forEach((panel) => {
            panel.style.setProperty("--parallax-y", "0px");
          });
        }
      });
    }, { threshold: 0, rootMargin: "90px 0px 90px 0px" });

    targets.forEach((el) => {
      showObserver.observe(el);
      resetObserver.observe(el);
    });
  }

  // ---------- Ambient Falling Petals & Gold Sparkles ----------
  function initAmbientPetals() {
    const layer = document.getElementById("ambient-petals-layer");
    if (!layer || layer.dataset.initialized === "1") return;
    const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    layer.dataset.initialized = "1";
    const isDesktop = window.innerWidth >= 768;
    const total = isDesktop ? 18 : 12;
    const petalColors = [
      "rgba(218, 126, 134, 0.58)",
      "rgba(235, 198, 182, 0.6)",
      "rgba(201, 164, 92, 0.54)",
      "rgba(196, 98, 108, 0.5)"
    ];

    const frag = document.createDocumentFragment();
    for (let i = 0; i < total; i += 1) {
      const isSparkle = i % 4 === 3;
      const el = document.createElement("span");
      el.className = isSparkle ? "wedding-sparkle" : "wedding-petal";

      const left = ((i + 0.5) / total) * 96 + (Math.random() * 5 - 2.5);
      const duration = isSparkle ? (11 + Math.random() * 6) : (9.5 + Math.random() * 6);
      const delay = -(Math.random() * duration);
      const drift = (Math.random() > 0.5 ? 1 : -1) * (24 + Math.random() * 30);
      const size = isSparkle ? (6 + Math.random() * 4) : (11 + Math.random() * 7);

      el.style.setProperty("--petal-x", `${Math.max(1, Math.min(97, left)).toFixed(1)}%`);
      el.style.setProperty("--petal-dur", `${duration.toFixed(2)}s`);
      el.style.setProperty("--petal-delay", `${delay.toFixed(2)}s`);
      el.style.setProperty("--petal-drift", `${drift.toFixed(1)}px`);
      el.style.setProperty("--petal-size", `${size.toFixed(1)}px`);
      if (!isSparkle) {
        el.style.setProperty("--petal-color", petalColors[i % petalColors.length]);
      }

      frag.appendChild(el);
    }
    layer.appendChild(frag);
  }

  // ---------- Auto-Scroll After 1s Inactivity ----------
  const autoScrollState = {
    enabled: true,
    active: false,
    idleTimer: null,
    rafId: null,
    lastTs: 0,
    carry: 0,
    wired: false
  };

  function initAutoScroll() {
    const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const toggleBtn = document.getElementById("auto-scroll-btn");
    const IDLE_DELAY_MS = 1000;

    if (prefersReduced) {
      autoScrollState.enabled = false;
    }

    function getSpeedPxPerSec() {
      return window.innerWidth >= 900 ? 55 : 48;
    }

    function isAtBottom() {
      return (window.scrollY || window.pageYOffset || 0) + window.innerHeight >= document.documentElement.scrollHeight - 2;
    }

    function isBlocked() {
      if (!autoScrollState.enabled || document.hidden) return true;
      const opening = document.getElementById("opening-screen");
      if (opening && !opening.hidden) return true;
      const qrModal = document.getElementById("qr-modal");
      const lbModal = document.getElementById("lightbox-modal");
      if ((qrModal && !qrModal.hidden) || (lbModal && !lbModal.hidden)) return true;
      const activeEl = document.activeElement;
      if (activeEl && activeEl.matches && activeEl.matches("input, select, textarea")) return true;
      if (isAtBottom()) return true;
      return false;
    }

    function syncAutoScrollBtn() {
      if (!toggleBtn) return;
      toggleBtn.classList.toggle("is-enabled", autoScrollState.enabled);
      toggleBtn.classList.toggle("is-scrolling", autoScrollState.active);
      toggleBtn.setAttribute("aria-pressed", String(autoScrollState.enabled));
      if (!autoScrollState.enabled) {
        toggleBtn.title = "Đã tắt tự động cuộn — bấm để bật";
      } else if (autoScrollState.active) {
        toggleBtn.title = "Đang tự động cuộn — bấm để tạm dừng";
      } else {
        toggleBtn.title = "Tự động cuộn (chờ 1s)";
      }
    }

    function stopLoop() {
      if (autoScrollState.rafId !== null) {
        window.cancelAnimationFrame(autoScrollState.rafId);
        autoScrollState.rafId = null;
      }
      autoScrollState.active = false;
      autoScrollState.carry = 0;
      autoScrollState.lastTs = 0;
      syncAutoScrollBtn();
    }

    function step(ts) {
      if (!autoScrollState.active || isBlocked()) {
        stopLoop();
        return;
      }
      if (!autoScrollState.lastTs) {
        autoScrollState.lastTs = ts;
      }
      const dt = Math.min(0.05, Math.max(0, (ts - autoScrollState.lastTs) / 1000));
      autoScrollState.lastTs = ts;

      autoScrollState.carry += getSpeedPxPerSec() * dt;
      const px = Math.floor(autoScrollState.carry);
      if (px >= 1) {
        autoScrollState.carry -= px;
        window.scrollBy({ top: px, left: 0, behavior: "instant" });
      }

      if (isAtBottom()) {
        stopLoop();
        return;
      }
      autoScrollState.rafId = window.requestAnimationFrame(step);
    }

    function startLoopNow() {
      if (autoScrollState.active || isBlocked()) {
        syncAutoScrollBtn();
        return;
      }
      autoScrollState.active = true;
      autoScrollState.carry = 0;
      autoScrollState.lastTs = 0;
      syncAutoScrollBtn();
      autoScrollState.rafId = window.requestAnimationFrame(step);
    }

    function scheduleIdleStart(delayMs = IDLE_DELAY_MS) {
      window.clearTimeout(autoScrollState.idleTimer);
      autoScrollState.idleTimer = null;
      if (!autoScrollState.enabled) {
        syncAutoScrollBtn();
        return;
      }
      autoScrollState.idleTimer = window.setTimeout(() => {
        autoScrollState.idleTimer = null;
        startLoopNow();
      }, delayMs);
    }

    function onUserActivity(delayMs = IDLE_DELAY_MS) {
      stopLoop();
      scheduleIdleStart(delayMs);
    }

    if (!autoScrollState.wired) {
      autoScrollState.wired = true;

      ["wheel", "touchstart", "touchmove", "pointerdown", "keydown"].forEach((evName) => {
        window.addEventListener(evName, (e) => {
          // Toggle button manages its own state directly
          if (toggleBtn && e.target && toggleBtn.contains(e.target)) return;
          onUserActivity(IDLE_DELAY_MS);
        }, { passive: true });
      });

      document.querySelectorAll(".desktop-nav-links a, .hero-scroll-btn, #scroll-top-btn").forEach((el) => {
        el.addEventListener("click", () => onUserActivity(1300));
      });

      const rsvpForm = document.getElementById("rsvp-form");
      if (rsvpForm) {
        rsvpForm.addEventListener("focusin", () => {
          window.clearTimeout(autoScrollState.idleTimer);
          autoScrollState.idleTimer = null;
          stopLoop();
        });
        rsvpForm.addEventListener("focusout", () => {
          scheduleIdleStart(IDLE_DELAY_MS);
        });
      }

      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          window.clearTimeout(autoScrollState.idleTimer);
          autoScrollState.idleTimer = null;
          stopLoop();
        } else {
          scheduleIdleStart(IDLE_DELAY_MS);
        }
      });

      window.addEventListener("wedding:modal-closed", () => {
        scheduleIdleStart(IDLE_DELAY_MS);
      });

      if (toggleBtn) {
        toggleBtn.addEventListener("click", () => {
          autoScrollState.enabled = !autoScrollState.enabled;
          if (!autoScrollState.enabled) {
            window.clearTimeout(autoScrollState.idleTimer);
            autoScrollState.idleTimer = null;
            stopLoop();
            showToast("Đã tạm dừng tự động cuộn");
          } else {
            showToast("Đã bật tự động cuộn");
            if (!isAtBottom()) {
              scheduleIdleStart(250);
            } else {
              syncAutoScrollBtn();
            }
          }
        });
      }
    }

    syncAutoScrollBtn();
    scheduleIdleStart(IDLE_DELAY_MS);
  }

  // ---------- Scroll Effects: Progress Bar, Parallax, Scroll-Spy & Floating Controls ----------
  let scrollEffectsWired = false;
  function initScrollEffects() {
    const progressBar = document.getElementById("scroll-progress-bar");
    const petalsLayer = document.getElementById("ambient-petals-layer");
    const rightControls = document.getElementById("floating-right-controls");
    const topBtn = document.getElementById("scroll-top-btn");

    if (progressBar) progressBar.hidden = false;
    if (petalsLayer) petalsLayer.hidden = false;
    if (rightControls) rightControls.hidden = false;

    initAmbientPetals();

    if (!scrollEffectsWired) {
      scrollEffectsWired = true;

      const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const triptychLeft = document.querySelector(".triptych-left");
      const triptychCenter = document.querySelector(".triptych-center");
      const triptychRight = document.querySelector(".triptych-right");
      const heroSection = document.getElementById("section-hero");
      const thankYouSection = document.getElementById("section-thankyou");
      const thankYouBg = document.querySelector(".thankyou-bg");

      const navLinks = Array.from(document.querySelectorAll(".desktop-nav-links a[href^='#']"));
      const spySections = navLinks
        .map((link) => {
          const id = link.getAttribute("href").slice(1);
          const sec = document.getElementById(id);
          return sec ? { id, sec, link } : null;
        })
        .filter(Boolean);

      let ticking = false;

      function updateScrollEffects() {
        ticking = false;
        const scrollY = window.scrollY || window.pageYOffset || 0;
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const progress = Math.max(0, Math.min(1, scrollY / maxScroll));

        // 1. Reading progress bar
        if (progressBar) {
          progressBar.style.transform = `scaleX(${progress.toFixed(4)})`;
        }

        // 2. Scroll-to-top button visibility
        if (topBtn) {
          topBtn.classList.toggle("is-visible", scrollY > 420);
        }

        // 3. Stronger scroll-linked parallax
        if (!prefersReduced) {
          const vh = window.innerHeight || 1;
          if (heroSection && triptychLeft && triptychRight) {
            const hr = heroSection.getBoundingClientRect();
            if (hr.bottom > -80 && hr.top < vh + 80) {
              const p = Math.max(-1, Math.min(1, (vh * 0.5 - (hr.top + hr.height * 0.5)) / vh));
              triptychLeft.style.setProperty("--parallax-y", `${(p * 24).toFixed(2)}px`);
              if (triptychCenter) {
                triptychCenter.style.setProperty("--parallax-y", `${(p * 8).toFixed(2)}px`);
              }
              triptychRight.style.setProperty("--parallax-y", `${(p * -20).toFixed(2)}px`);
            }
          }
          if (thankYouSection && thankYouBg) {
            const tr = thankYouSection.getBoundingClientRect();
            if (tr.bottom > -80 && tr.top < vh + 80) {
              const tp = Math.max(-1, Math.min(1, ((tr.top + tr.height * 0.5) - vh * 0.5) / vh));
              thankYouBg.style.setProperty("--ty-parallax", `${(tp * 28).toFixed(2)}px`);
            }
          }
        }

        // 4. Desktop sticky nav scroll-spy
        if (spySections.length) {
          const threshold = Math.min(280, window.innerHeight * 0.35);
          let activeId = spySections[0].id;
          for (let i = 0; i < spySections.length; i += 1) {
            const { id, sec } = spySections[i];
            if (sec.getBoundingClientRect().top <= threshold) {
              activeId = id;
            }
          }
          if (scrollY + window.innerHeight >= document.documentElement.scrollHeight - 40) {
            activeId = spySections[spySections.length - 1].id;
          }
          spySections.forEach(({ id, link }) => {
            link.classList.toggle("is-active", id === activeId);
          });
        }
      }

      function requestUpdate() {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(updateScrollEffects);
        }
      }

      window.addEventListener("scroll", requestUpdate, { passive: true });
      window.addEventListener("resize", requestUpdate, { passive: true });

      if (topBtn) {
        topBtn.addEventListener("click", () => {
          window.scrollTo({ top: 0, behavior: prefersReduced ? "instant" : "smooth" });
        });
      }

      updateScrollEffects();
    }

    initAutoScroll();
  }

  // ---------- Open Invitation Transition ----------
  function openInvitation() {
    const opening = document.getElementById("opening-screen");
    const main = document.getElementById("main-invitation");
    const musicWrap = document.getElementById("music-control-wrap");

    if (opening.classList.contains("is-opening")) return;
    opening.classList.add("is-opening");

    main.hidden = false;
    window.scrollTo({ top: 0, behavior: "instant" });
    musicWrap.hidden = false;

    startMusic();
    initScrollReveal();
    initScrollEffects();

    window.setTimeout(() => {
      opening.hidden = true;
    }, 660);
  }

  // ---------- Wire Events ----------
  function wireEvents() {
    // Open envelope
    document.getElementById("open-envelope-btn").addEventListener("click", openInvitation);

    // Smooth-scroll section links without overwriting #Ten=... / #nha=gai hash params
    document.querySelectorAll('.desktop-nav-brand[href^="#section-"], .desktop-nav-links a[href^="#section-"], .hero-scroll-btn[href^="#section-"]').forEach((link) => {
      link.addEventListener("click", (e) => {
        const targetId = link.getAttribute("href").slice(1);
        const targetEl = document.getElementById(targetId);
        if (!targetEl) return;
        e.preventDefault();
        const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        targetEl.scrollIntoView({ behavior: prefersReduced ? "instant" : "smooth", block: "start" });
      });
    });

    // Optional inline guest editing & link builder (only present if creator controls exist)
    const quickBox = document.getElementById("opening-quick-input");
    const quickInput = document.getElementById("opening-guest-input");
    const inlineEditBtn = document.getElementById("inline-edit-guest-btn");
    if (inlineEditBtn && quickBox && quickInput) {
      inlineEditBtn.addEventListener("click", () => {
        quickBox.hidden = !quickBox.hidden;
        if (!quickBox.hidden) {
          quickInput.value = hasCustomGuestName ? currentGuestName : "";
          quickInput.focus();
        }
      });
      quickInput.addEventListener("input", () => applyGuestName(quickInput.value, true));
      const openingCopyBtn = document.getElementById("opening-copy-link-btn");
      if (openingCopyBtn) {
        openingCopyBtn.addEventListener("click", () => {
          const url = buildInviteUrl(quickInput.value.trim());
          copyText(url, "Đã sao chép link mời cá nhân hóa!");
        });
      }
      const doneEditBtn = document.getElementById("opening-done-edit-btn");
      if (doneEditBtn) {
        doneEditBtn.addEventListener("click", () => { quickBox.hidden = true; });
      }
    }

    ["open-link-builder-btn", "footer-link-builder-btn", "desktop-link-builder-btn"].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener("click", openLinkModal);
    });

    const linkGuestInput = document.getElementById("link-guest-input");
    if (linkGuestInput) {
      linkGuestInput.addEventListener("input", () => {
        const val = linkGuestInput.value.trim();
        document.getElementById("link-preview-name").textContent = val || cfg.couple.defaultGuestName;
        document.getElementById("generated-url-output").value = buildInviteUrl(val);
      });
      const copyUrlBtn = document.getElementById("copy-invite-url-btn");
      if (copyUrlBtn) {
        copyUrlBtn.addEventListener("click", () => {
          copyText(document.getElementById("generated-url-output").value, "Đã sao chép đường dẫn thiệp mời!");
        });
      }
      const applyBtn = document.getElementById("apply-guest-name-btn");
      if (applyBtn) {
        applyBtn.addEventListener("click", () => {
          applyGuestName(linkGuestInput.value, true);
          closeModal("link-modal");
          showToast("Đã cập nhật tên khách mời trên thiệp!");
        });
      }
    }

    // Music toggle
    document.getElementById("toggle-music").addEventListener("click", toggleMusic);
    const musicLabelBtn = document.getElementById("music-track-label");
    if (musicLabelBtn) musicLabelBtn.addEventListener("click", toggleMusic);

    // Gift cards
    document.querySelectorAll(".gift-card").forEach((btn) => {
      btn.addEventListener("click", () => openGiftModal(btn.dataset.giftSide));
    });

    // Copy STK
    document.getElementById("copy-stk-btn").addEventListener("click", (e) => {
      const stk = e.currentTarget.dataset.stk || "";
      copyText(stk, `Đã sao chép số tài khoản ${stk}!`);
    });

    // Modal close buttons & backdrop clicks
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });

    ["qr-modal", "link-modal"].forEach((id) => {
      const m = document.getElementById(id);
      if (m) {
        m.addEventListener("click", (e) => {
          if (e.target.id === id) closeModal(id);
        });
      }
    });

    // Album & photo strip lightbox triggers
    document.addEventListener("click", (e) => {
      const trigger = e.target.closest("[data-photo-index]");
      if (trigger) {
        showLightboxAt(Number(trigger.dataset.photoIndex));
      }
    });

    document.getElementById("lightbox-close-btn").addEventListener("click", () => closeModal("lightbox-modal"));
    document.getElementById("lightbox-prev-btn").addEventListener("click", () => showLightboxAt(lightboxIndex - 1));
    document.getElementById("lightbox-next-btn").addEventListener("click", () => showLightboxAt(lightboxIndex + 1));
    document.getElementById("lightbox-modal").addEventListener("click", (e) => {
      if (e.target.id === "lightbox-modal") closeModal("lightbox-modal");
    });

    // Swipe support for lightbox
    let touchStartX = 0;
    const lb = document.getElementById("lightbox-modal");
    lb.addEventListener("touchstart", (e) => {
      touchStartX = e.changedTouches[0].clientX;
    }, { passive: true });
    lb.addEventListener("touchend", (e) => {
      const dx = e.changedTouches[0].clientX - touchStartX;
      if (Math.abs(dx) > 45) {
        showLightboxAt(dx < 0 ? lightboxIndex + 1 : lightboxIndex - 1);
      }
    }, { passive: true });

    // Keyboard navigation
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeModal("qr-modal");
        closeModal("link-modal");
        closeModal("lightbox-modal");
      } else if (!document.getElementById("lightbox-modal").hidden) {
        if (e.key === "ArrowLeft") showLightboxAt(lightboxIndex - 1);
        if (e.key === "ArrowRight") showLightboxAt(lightboxIndex + 1);
      }
    });

    // RSVP submit
    document.getElementById("rsvp-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("rsvp-name").value.trim();
      const side = document.getElementById("rsvp-side").value;
      const attendance = document.getElementById("rsvp-attendance").value;
      const wish = document.getElementById("rsvp-wish").value.trim();
      const feedback = document.getElementById("rsvp-feedback");

      if (!name) {
        feedback.textContent = "Vui lòng nhập tên của bạn nhé!";
        document.getElementById("rsvp-name").focus();
        return;
      }
      if (!side) {
        feedback.textContent = "Vui lòng chọn bạn là khách mời của Cô Dâu hay Chú Rể!";
        return;
      }
      if (!attendance) {
        feedback.textContent = "Vui lòng chọn thông tin tham dự!";
        return;
      }

      const entry = {
        name,
        side,
        attendance,
        wish,
        createdAt: new Date().toISOString()
      };

      saveWish(entry);
      renderWishes();

      if (cfg.rsvpWebhookUrl) {
        try {
          await fetch(cfg.rsvpWebhookUrl, {
            method: "POST",
            mode: "no-cors",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(entry)
          });
        } catch (_err) {
          // Local confirmation still shown
        }
      }

      feedback.textContent = "Cảm ơn bạn đã gửi xác nhận và lời chúc tốt đẹp đến chúng mình! ♥";
      document.getElementById("rsvp-wish").value = "";
      showToast("Đã gửi xác nhận thành công!");
    });
  }

  // ---------- Init ----------
  populateConfig();
  startCountdown();
  initAudioPlayer();
  wireEvents();
})();
