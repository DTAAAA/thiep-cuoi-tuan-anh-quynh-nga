(() => {
  "use strict";

  const cfg = window.WEDDING_CONFIG;
  if (!cfg) return;

  const STORAGE_KEY_WISHES = "wedding_rsvp_wishes_ta_qn_2027";
  const qs = new URLSearchParams(window.location.search);
  const initialGuest = (qs.get("Ten") || qs.get("ten") || "").trim();
  const isBrideVersion = (qs.get("nha") || qs.get("side") || "").toLowerCase() === "gai";

  let currentGuestName = initialGuest || cfg.couple.defaultGuestName;
  let hasCustomGuestName = Boolean(initialGuest);
  let lightboxIndex = 0;
  let toastTimer = null;

  // ---------- Audio Manager (MP3 override -> YouTube "Váy Cưới" -> Web Audio Piano fallback) ----------
  const musicCfg = cfg.music || {
    title: "Váy Cưới - Kai Đinh x ERIK",
    shortTitle: "Váy Cưới",
    youtubeVideoId: "",
    fallbackYoutubeId: "",
    customMusicUrl: cfg.customMusicUrl || ""
  };

  const musicState = {
    playing: false,
    mode: "none", // "mp3" | "youtube" | "piano"
    pendingPlay: false,
    ytReady: false,
    ytPlayer: null,
    ytTriedFallback: false,
    ctx: null,
    audioEl: null,
    chordTimer: null,
    noteSpawnTimer: null,
    chordIdx: 0
  };

  // Soft romantic fallback piano arpeggios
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

  let playCheckTimer = null;

  function sendYTCommand(func, args = []) {
    const iframe = document.getElementById("yt-player");
    if (!iframe || !iframe.contentWindow) return;
    try {
      iframe.contentWindow.postMessage(
        JSON.stringify({ event: "command", func, args }),
        "https://www.youtube.com"
      );
    } catch (_err) {}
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

  function scheduleHonestPlaybackCheck() {
    window.clearTimeout(playCheckTimer);
    playCheckTimer = window.setTimeout(() => {
      if (musicState.mode !== "youtube" || !musicState.playing) return;
      if (!musicState.ytPlayer || !musicState.ytReady || typeof musicState.ytPlayer.getPlayerState !== "function") return;
      const st = musicState.ytPlayer.getPlayerState();
      // 1 = PLAYING, 3 = BUFFERING
      if (st !== 1 && st !== 3) {
        musicState.playing = false;
        stopNoteSpawner();
        updateMusicLabelHint("Bấm để nghe • Váy Cưới", "Bấm nghe nhạc");
      }
    }, 2200);
  }

  function initYouTubePlayer() {
    if (musicCfg.customMusicUrl || cfg.customMusicUrl || !musicCfg.youtubeVideoId) return;

    // Ensure pre-rendered iframe matches configured videoId and includes origin when on http(s)
    const iframe = document.getElementById("yt-player");
    if (iframe && iframe.tagName === "IFRAME") {
      const isHttp = window.location.protocol === "http:" || window.location.protocol === "https:";
      const expectedBase = `https://www.youtube.com/embed/${musicCfg.youtubeVideoId}`;
      const currentSrc = iframe.getAttribute("src") || "";
      if (!currentSrc.startsWith(expectedBase) || (isHttp && !currentSrc.includes("origin="))) {
        const params = new URLSearchParams({
          enablejsapi: "1",
          playsinline: "1",
          rel: "0",
          controls: "1",
          loop: "1",
          playlist: musicCfg.youtubeVideoId
        });
        if (isHttp) params.set("origin", window.location.origin);
        iframe.src = `${expectedBase}?${params.toString()}`;
      }
    }

    if (window.YT && window.YT.Player) {
      createYTPlayerInstance();
      return;
    }
    window.onYouTubeIframeAPIReady = () => createYTPlayerInstance();
    if (!document.getElementById("yt-iframe-api-script")) {
      const tag = document.createElement("script");
      tag.id = "yt-iframe-api-script";
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      document.head.appendChild(tag);
    }
  }

  function createYTPlayerInstance() {
    const host = document.getElementById("yt-player");
    if (!host || musicState.ytPlayer) return;

    try {
      musicState.ytPlayer = new window.YT.Player("yt-player", {
        events: {
          onReady: () => {
            musicState.ytReady = true;
            if (musicState.pendingPlay) {
              musicState.pendingPlay = false;
              playYouTubeNow();
            }
          },
          onStateChange: (event) => {
            if (!window.YT || !window.YT.PlayerState) return;
            if (event.data === window.YT.PlayerState.PLAYING) {
              window.clearTimeout(playCheckTimer);
              musicState.mode = "youtube";
              musicState.playing = true;
              updateMusicUI();
              startNoteSpawner();
            } else if (event.data === window.YT.PlayerState.PAUSED) {
              if (musicState.mode === "youtube") {
                musicState.playing = false;
                updateMusicUI();
                stopNoteSpawner();
              }
            } else if (event.data === window.YT.PlayerState.ENDED) {
              if (musicState.playing && musicState.ytPlayer) {
                musicState.ytPlayer.seekTo(0, true);
                musicState.ytPlayer.playVideo();
              }
            }
          },
          onError: () => {
            window.clearTimeout(playCheckTimer);
            if (!musicState.ytTriedFallback && musicCfg.fallbackYoutubeId && musicState.ytPlayer) {
              musicState.ytTriedFallback = true;
              musicState.ytPlayer.loadVideoById(musicCfg.fallbackYoutubeId);
              if (musicState.playing || musicState.pendingPlay) {
                musicState.pendingPlay = false;
                musicState.ytPlayer.unMute();
                musicState.ytPlayer.setVolume(80);
                musicState.ytPlayer.playVideo();
              }
            } else if (musicState.playing || musicState.pendingPlay) {
              musicState.pendingPlay = false;
              startPianoFallback();
            }
          }
        }
      });
    } catch (_err) {
      if (musicState.pendingPlay) {
        musicState.pendingPlay = false;
        startPianoFallback();
      }
    }
  }

  function playYouTubeNow() {
    musicState.mode = "youtube";
    musicState.playing = true;
    updateMusicUI();
    startNoteSpawner();

    if (!musicState.ytPlayer || !musicState.ytReady) {
      musicState.pendingPlay = true;
      // Fire synchronously inside the user gesture via postMessage in case iframe already loaded
      sendYTCommand("unMute");
      sendYTCommand("setVolume", [80]);
      sendYTCommand("playVideo");
      scheduleHonestPlaybackCheck();
      return;
    }
    try {
      musicState.ytPlayer.unMute();
      musicState.ytPlayer.setVolume(80);
      musicState.ytPlayer.playVideo();
      scheduleHonestPlaybackCheck();
    } catch (_err) {
      startPianoFallback();
    }
  }

  // Expose read-only music diagnostic status
  window.__getMusicStatus = () => {
    const p = musicState.ytPlayer;
    return {
      playing: musicState.playing,
      mode: musicState.mode,
      ytReady: musicState.ytReady,
      videoId: musicCfg.youtubeVideoId,
      playerState: p && musicState.ytReady && typeof p.getPlayerState === "function" ? p.getPlayerState() : null,
      videoData: p && musicState.ytReady && typeof p.getVideoData === "function" ? p.getVideoData() : null
    };
  };

  function startMusic() {
    const mp3Url = musicCfg.customMusicUrl || cfg.customMusicUrl;
    if (mp3Url) {
      if (!musicState.audioEl) {
        musicState.audioEl = new Audio(mp3Url);
        musicState.audioEl.loop = true;
        musicState.audioEl.volume = 0.6;
      }
      musicState.mode = "mp3";
      musicState.playing = true;
      updateMusicUI();
      startNoteSpawner();
      musicState.audioEl.play().catch(() => {
        musicState.playing = false;
        updateMusicUI();
        stopNoteSpawner();
      });
      return;
    }

    if (musicCfg.youtubeVideoId) {
      initYouTubePlayer();
      playYouTubeNow();
      return;
    }

    startPianoFallback();
  }

  function stopMusic() {
    window.clearTimeout(playCheckTimer);
    musicState.playing = false;
    musicState.pendingPlay = false;
    updateMusicUI();
    stopNoteSpawner();
    if (musicState.audioEl) {
      musicState.audioEl.pause();
    }
    if (musicState.ytPlayer && musicState.ytReady && typeof musicState.ytPlayer.pauseVideo === "function") {
      try { musicState.ytPlayer.pauseVideo(); } catch (_err) {}
    } else {
      sendYTCommand("pauseVideo");
    }
    if (musicState.chordTimer) {
      window.clearTimeout(musicState.chordTimer);
      musicState.chordTimer = null;
    }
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
    const url = new URL(window.location.href);
    url.searchParams.delete("ten");
    if (guestName && guestName.trim()) {
      url.searchParams.set("Ten", guestName.trim());
    } else {
      url.searchParams.delete("Ten");
    }
    return url.toString();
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

    // Swap 2-column Families Grid (NHÀ GÁI left | NHÀ TRAI right)
    const famGrid = document.querySelector(".families-grid");
    if (famGrid && famGrid.children.length === 2) {
      famGrid.appendChild(famGrid.children[0]);
    }

    // Swap Couple Heart Row (Cô Dâu left | Chú Rể right)
    const heartRow = document.querySelector(".couple-heart-row");
    if (heartRow && heartRow.children.length === 3) {
      const first = heartRow.children[0];
      const heart = heartRow.children[1];
      const last = heartRow.children[2];
      heartRow.appendChild(last);
      heartRow.appendChild(heart);
      heartRow.appendChild(first);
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

    // Swap Gifts Grid (Nhà gái left | Nhà trai right)
    const giftsGrid = document.querySelector(".gifts-grid");
    if (giftsGrid && giftsGrid.children.length === 2) {
      giftsGrid.appendChild(giftsGrid.children[0]);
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

    renderEvents("bride-events-container", cfg.events.bride);
    renderEvents("groom-events-container", cfg.events.groom);
    renderVenues();
    renderCalendar();
    renderAlbum();
    applyBrideVersionLayout();

    applyGuestName(initialGuest, true);
  }

  function renderEvents(containerId, list) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const ringSvg = `
      <svg class="event-ring-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
        <circle cx="9.5" cy="13.5" r="5"></circle>
        <circle cx="15" cy="11.5" r="5"></circle>
        <path d="M13.5 6.5l1.5-2 1.5 2-1.5 1.2z" fill="currentColor"></path>
      </svg>`;

    container.innerHTML = list.map((ev) => `
      <article class="event-block reveal">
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
    container.innerHTML = venues.map((v) => `
      <article class="venue-card reveal">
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
      <button type="button" class="album-tile reveal" data-photo-index="${photoIdx}" aria-label="Xem ảnh ${pos + 1}: ${photo.alt}">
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

  // ---------- Scroll Reveal ----------
  function initScrollReveal() {
    const targets = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window)) {
      targets.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });

    targets.forEach((el) => observer.observe(el));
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

    window.setTimeout(() => {
      opening.hidden = true;
    }, 660);
  }

  // ---------- Wire Events ----------
  function wireEvents() {
    // Open envelope
    document.getElementById("open-envelope-btn").addEventListener("click", openInvitation);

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
  initYouTubePlayer();
  wireEvents();
})();
