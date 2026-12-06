let TRACKS = window.TRACKS || [];
const BG = {
  day: "./background/day.mp4",
  night: "./background/night.mp4",
  dayMobile: "./background/mob_day.mp4",
  nightMobile: "./background/mob_night.mp4",
};
const $ = (id) => document.getElementById(id);
const DOM = {
  video: $("backgroundVideo"),
  playBtns: [$("playBtn"), $("playBtnMob")],
  prevBtns: [$("prevBtn"), $("prevBtnMob")],
  nextBtns: [$("nextBtn"), $("nextBtnMob")],
  chooseBtns: [$("chooseBtn"), $("chooseBtnMob")],
  rainBtn: $("rainBtn"),
  modeBtn: $("modeBtn"),
  title: $("trackTitle"),
  artist: $("trackArtist"),
  cover: $("coverArt"),
  player: $("player"),
  counter: $("trackCounter"),
  current: $("currentTime"),
  duration: $("duration"),
  progress: $("progressArea"),
  fill: $("progressFill"),
  modal: $("trackModal"),
  close: $("closeModal"),
  search: $("searchInput"),
  list: $("trackList"),
  rain: $("rain"),
};
if (DOM.cover) {
  DOM.cover.addEventListener("error", () => {
    if (DOM.cover.src.includes("mqdefault")) {
      DOM.cover.src = DOM.cover.src.replace("mqdefault", "hqdefault");
      return;
    }
    DOM.cover.classList.add("is-missing");
  });
}
/* ---------- YouTube player state ---------- */
const YT = {
  frame: null,
  ready: false,
  playing: false,
  pending: null,
  timer: null,
  errorStreak: 0,
  current: 0,
  duration: 0,
  widgetId: "bfm-yt-player",
  handshake: null,
  endTimer: null,
  lastState: -1,
  muted: false,
  unmuteAt: 0,
  warming: false,
  warmedIndex: null,
  userStarted: false,
};
const YT_ORIGINS = [
  "https://www.youtube.com",
  "https://www.youtube-nocookie.com",
];
let currentIndex = 0;
let mode = "night";
let rainEnabled = false;
let dragging = false;
let currentBackground = "";
const formatTime = (seconds) => {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  return `${Math.floor(seconds / 60)}:${String(
    Math.floor(seconds % 60),
  ).padStart(2, "0")}`;
};
function isMobile() {
  return window.matchMedia("(max-width: 767px)").matches;
}
function getBackground() {
  if (isMobile()) {
    return mode === "night" ? BG.nightMobile : BG.dayMobile;
  }
  return mode === "night" ? BG.night : BG.day;
}
function setBackground(force = false) {
  const background = getBackground();
  if (!force && background === currentBackground) {
    return;
  }
  currentBackground = background;
  DOM.video.classList.add("opacity-0");
  setTimeout(() => {
    DOM.video.src = background;
    DOM.video.load();
    const playPromise = DOM.video.play();
    if (playPromise) {
      playPromise.catch(() => {});
    }
    DOM.video.classList.remove("opacity-0");
  }, 300);
}
function updatePlayIcon() {
  DOM.playBtns.forEach((btn) => {
    if (!btn) return;
    btn.innerHTML = YT.playing
      ? '<i class="fa-solid fa-pause"></i>'
      : '<i class="fa-solid fa-play"></i>';
    btn.setAttribute("aria-label", YT.playing ? "Pause" : "Play");
  });
  if (DOM.player) {
    DOM.player.classList.toggle("is-playing", YT.playing);
  }
}
/* ---------- progress ---------- */
function startProgress() {
  stopProgress();
  YT.timer = setInterval(updateProgressUi, 250);
}
function stopProgress() {
  if (YT.timer) {
    clearInterval(YT.timer);
    YT.timer = null;
  }
}
function updateProgressUi() {
  if (!YT.ready) return;
  const duration = YT.duration || 0;
  const current = YT.current || 0;
  if (duration > 0) {
    DOM.duration.textContent = formatTime(duration);
  }
  if (dragging) return;
  DOM.current.textContent = formatTime(current);
  if (duration > 0) {
    DOM.fill.style.width = `${(current / duration) * 100}%`;
  }
}
/* ---------- track loading ---------- */
function loadTrack(index, autoplay = false) {
  if (!TRACKS.length) return;
  currentIndex = (index + TRACKS.length) % TRACKS.length;
  const track = TRACKS[currentIndex];
  DOM.title.textContent = track.title;
  DOM.artist.textContent = track.artist;
  document.title = `${track.title} · Bundelkhand FM`;
  if (DOM.cover) {
    DOM.cover.classList.remove("is-missing");
    DOM.cover.src = `https://i.ytimg.com/vi/${track.yt}/mqdefault.jpg`;
  }
  DOM.current.textContent = "0:00";
  DOM.duration.textContent = "0:00";
  DOM.fill.style.width = "0%";
  renderTracks(DOM.search.value);
  updatePlayIcon();
  if (!YT.ready) {
    YT.pending = { index: currentIndex, autoplay };
    return;
  }
  YT.current = 0;
  YT.duration = 0;
  if (autoplay) {
    YT.userStarted = true;
    YT.playing = true;
    updatePlayIcon();
    startProgress();
    ytCommand("unMute");
    /* the pre-warmed video is already buffered: just unmute and play it */
    if (YT.warmedIndex === currentIndex) {
      YT.warmedIndex = null;
      ytCommand("playVideo");
    } else {
      YT.warmedIndex = null;
      ytCommand("loadVideoById", [track.yt]);
      ytCommand("playVideo");
    }
  } else {
    ytCommand("cueVideoById", [track.yt]);
    YT.playing = false;
    stopProgress();
  }
  updatePlayIcon();
}
function togglePlay() {
  if (!TRACKS.length) return;
  if (!YT.ready) {
    YT.pending = { index: currentIndex, autoplay: true };
    YT.userStarted = true;
    createPlayer();
    return;
  }
  if (YT.playing) {
    ytCommand("pauseVideo");
    YT.playing = false;
    stopProgress();
    updateProgressUi();
  } else {
    /* instant feedback: flip the UI before the network catches up */
    YT.userStarted = true;
    YT.playing = true;
    startProgress();
    updateProgressUi();
    ytCommand("unMute");
    ytCommand("playVideo");
  }
  updatePlayIcon();
}
/* ---------- list ---------- */
function renderTracks(query = "") {
  const value = query.trim().toLowerCase();
  const tracks = TRACKS.map((track, index) => ({
    ...track,
    index,
  })).filter((track) =>
    `${track.title} ${track.artist}`.toLowerCase().includes(value),
  );
  if (!tracks.length) {
    DOM.list.innerHTML = '<div class="list-empty">No track found</div>';
    return;
  }
  DOM.list.innerHTML = tracks
    .map((track) => {
      const active = track.index === currentIndex;
      return `
        <button
          data-index="${track.index}"
          class="track-item${active ? " is-active" : ""}"
          aria-current="${active ? "true" : "false"}"
        >
          <span class="t-num">${String(track.index + 1).padStart(2, "0")}</span>
          <span class="t-cover">
            <img
              src="https://i.ytimg.com/vi/${track.yt}/mqdefault.jpg"
              alt=""
              loading="lazy"
              decoding="async"
              onerror="this.onerror = null; this.src = this.src.replace('mqdefault', 'hqdefault')"
              onload="if (this.naturalWidth < 200) this.style.visibility = 'hidden'"
            />
          </span>
          <span class="t-meta">
            <span class="t-title">${track.title}</span>
            <span class="t-artist">${track.artist}</span>
          </span>
          <span class="t-mark" aria-hidden="true">
            ${
              active
                ? '<span class="equalizer"><i></i><i></i><i></i></span>'
                : '<i class="fa-solid fa-play"></i>'
            }
          </span>
        </button>
      `;
    })
    .join("");
}
function openModal() {
  renderTracks(DOM.search.value);
  DOM.modal.classList.remove("opacity-0", "invisible");
  DOM.modal.classList.add("opacity-100", "visible");
  setTimeout(() => DOM.search.focus(), 100);
}
function closeModal() {
  DOM.modal.classList.remove("opacity-100", "visible");
  DOM.modal.classList.add("opacity-0", "invisible");
  DOM.search.value = "";
}
function paintModeChip() {
  if (!DOM.modeBtn) return;
  DOM.modeBtn.setAttribute("aria-pressed", String(mode === "night"));
  DOM.modeBtn.innerHTML =
    mode === "night"
      ? '<i class="fa-solid fa-moon"></i><span>Night</span>'
      : '<i class="fa-solid fa-sun"></i><span>Day</span>';
}
function setMode(next) {
  mode = next;
  setBackground(true);
  paintModeChip();
}
function createRain() {
  DOM.rain.innerHTML = "";
  const amount = innerWidth < 768 ? 120 : 240;
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < amount; i++) {
    const drop = document.createElement("span");
    drop.className = "rain-drop";
    drop.style.left = `${Math.random() * 110}%`;
    drop.style.height = `${25 + Math.random() * 45}px`;
    drop.style.opacity = `${0.15 + Math.random() * 0.35}`;
    drop.style.animationDuration = `${0.35 + Math.random() * 0.8}s`;
    drop.style.animationDelay = `${Math.random() * 2}s`;
    drop.style.transform = `rotate(${9 + Math.random() * 7}deg)`;
    fragment.appendChild(drop);
  }
  DOM.rain.appendChild(fragment);
}
function toggleRain() {
  rainEnabled = !rainEnabled;
  if (rainEnabled) {
    createRain();
    DOM.rain.classList.remove("hidden");
  } else {
    DOM.rain.classList.add("hidden");
  }
  DOM.rainBtn.setAttribute("aria-pressed", String(rainEnabled));
}
/* ---------- seek ---------- */
function percentFromEvent(e) {
  const rect = DOM.progress.getBoundingClientRect();
  const x = e.clientX - rect.left;
  return Math.max(0, Math.min(1, x / rect.width));
}
function paintProgress(percent) {
  DOM.fill.style.width = `${percent * 100}%`;
  if (!YT.ready) return;
  const duration = YT.duration || 0;
  if (duration > 0) {
    DOM.current.textContent = formatTime(percent * duration);
  }
}
function seekToPercent(percent) {
  if (!YT.ready) return;
  const duration = YT.duration || 0;
  if (duration > 0) {
    YT.current = percent * duration;
    ytCommand("seekTo", [YT.current, true]);
  }
}
/* ---------- YouTube embed (postMessage) ---------- */
function ytCommand(func, args = []) {
  const frame = YT.frame;
  if (!frame || !frame.contentWindow) return;
  try {
    frame.contentWindow.postMessage(
      JSON.stringify({ event: "command", func, args }),
      "*",
    );
  } catch (_) {
    /* ignore */
  }
}
function ytListen() {
  const frame = YT.frame;
  if (!frame || !frame.contentWindow) return;
  try {
    frame.contentWindow.postMessage(
      JSON.stringify({
        event: "listening",
        id: YT.widgetId,
        channel: "widget",
      }),
      "*",
    );
  } catch (_) {
    /* ignore */
  }
}
function onYtReady() {
  if (YT.ready) return;
  YT.ready = true;
  clearInterval(YT.handshake);
  const pending = YT.pending;
  YT.pending = null;
  if (YT.warming) {
    /* the warming frame already holds the first track: keep it buffering */
    if (pending && pending.autoplay) {
      loadTrack(pending.index, true);
    } else {
      renderTracks(DOM.search.value);
    }
  } else if (pending) {
    loadTrack(pending.index, pending.autoplay);
  } else {
    loadTrack(currentIndex, false);
  }
}
function onYtState(state) {
  if (state === 1) {
    clearTimeout(YT.endTimer);
    YT.errorStreak = 0;
    if (!YT.userStarted) {
      /* silent pre-warm playback: keep the UI showing "paused" */
      YT.playing = false;
      updatePlayIcon();
      return;
    }
    YT.playing = true;
    updatePlayIcon();
    startProgress();
    updateProgressUi();
  } else if (state === 2) {
    YT.playing = false;
    updatePlayIcon();
    stopProgress();
    updateProgressUi();
  } else if (state === 0) {
    YT.playing = false;
    updatePlayIcon();
    stopProgress();
    updateProgressUi();
    clearTimeout(YT.endTimer);
    YT.endTimer = setTimeout(() => {
      if (!YT.userStarted || YT.playing || YT.lastState !== 0) return;
      loadTrack(currentIndex + 1, true);
    }, 2000);
  }
}
function onYtError() {
  YT.playing = false;
  updatePlayIcon();
  stopProgress();
  YT.errorStreak += 1;
  if (YT.errorStreak >= TRACKS.length) return;
  setTimeout(() => loadTrack(currentIndex + 1, true), 400);
}
function applyYtInfo(info) {
  if (!YT.ready) {
    /* the player is alive as soon as it reports info */
    onYtReady();
  }
  if (typeof info.duration === "number" && info.duration > 0) {
    YT.duration = info.duration;
  }
  if (typeof info.currentTime === "number") {
    YT.current = info.currentTime;
  }
  if (typeof info.muted === "boolean") {
    YT.muted = info.muted;
  }
  if (YT.muted && YT.userStarted) {
    const now = Date.now();
    if (now - YT.unmuteAt > 700) {
      YT.unmuteAt = now;
      ytCommand("unMute");
    }
  }
  if (
    typeof info.playerState === "number" &&
    info.playerState !== YT.lastState
  ) {
    YT.lastState = info.playerState;
    if (info.playerState !== 3 && info.playerState !== -1) {
      onYtState(info.playerState);
    }
  }
}
function handleYtMessage(event) {
  if (YT_ORIGINS.indexOf(event.origin) === -1) return;
  let data;
  try {
    data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
  } catch (_) {
    return;
  }
  if (!data || data.id !== YT.widgetId) return;
  if (data.event === "onReady") {
    onYtReady();
  } else if (data.event === "onError") {
    onYtError();
  } else if (data.event === "onStateChange") {
    onYtState(Number(data.info));
  } else if (data.event === "infoDelivery" && data.info) {
    applyYtInfo(data.info);
  }
}
function playerSrc(id, autoplay, mute) {
  const params = new URLSearchParams({
    enablejsapi: "1",
    autoplay: autoplay ? "1" : "0",
    mute: mute ? "1" : "0",
    controls: "0",
    disablekb: "1",
    fs: "0",
    modestbranding: "1",
    rel: "0",
    playsinline: "1",
    iv_load_policy: "3",
  });
  if (
    window.location.protocol === "http:" ||
    window.location.protocol === "https:"
  ) {
    params.set("origin", window.location.origin);
  }
  return `https://www.youtube.com/embed/${id}?${params.toString()}`;
}
function createPlayer() {
  if (YT.frame || !TRACKS.length) return;
  const holder = document.createElement("div");
  holder.setAttribute("aria-hidden", "true");
  holder.style.cssText =
    "position:fixed;left:0;bottom:0;width:200px;height:200px;opacity:0;overflow:hidden;pointer-events:none;z-index:0;";
  const frame = document.createElement("iframe");
  frame.id = "yt-player-frame";
  frame.title = "Song player";
  frame.width = "480";
  frame.height = "270";
  frame.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture");
  frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
  frame.style.border = "0";
  /* start muted-autoplay so the first song is already buffered before the
     listener presses play; the click only needs to unmute it */
  frame.src = playerSrc(TRACKS[currentIndex].yt, true, true);
  holder.appendChild(frame);
  document.body.appendChild(holder);
  YT.frame = frame;
  YT.warming = true;
  YT.warmedIndex = currentIndex;
  const handshake = () => {
    ytListen();
    clearInterval(YT.handshake);
    let tries = 0;
    YT.handshake = setInterval(() => {
      tries += 1;
      ytListen();
      if (YT.ready || tries > 80) {
        clearInterval(YT.handshake);
      }
    }, 150);
  };
  handshake();
  frame.addEventListener("load", handshake);
}
window.addEventListener("message", handleYtMessage);
/* ---------- wiring ---------- */
DOM.playBtns.forEach((btn) => {
  if (btn) {
    btn.addEventListener("click", togglePlay);
  }
});
DOM.nextBtns.forEach((btn) => {
  if (btn) {
    btn.addEventListener("click", () => {
      loadTrack(currentIndex + 1, true);
    });
  }
});
DOM.prevBtns.forEach((btn) => {
  if (btn) {
    btn.addEventListener("click", () => {
      loadTrack(currentIndex - 1, true);
    });
  }
});
DOM.chooseBtns.forEach((btn) => {
  if (btn) {
    btn.addEventListener("click", openModal);
  }
});
DOM.close.addEventListener("click", closeModal);
DOM.rainBtn.addEventListener("click", toggleRain);
DOM.modeBtn.addEventListener("click", () => {
  setMode(mode === "night" ? "day" : "night");
});
DOM.search.addEventListener("input", () => {
  renderTracks(DOM.search.value);
});
DOM.list.addEventListener("click", (e) => {
  const button = e.target.closest("[data-index]");
  if (!button) return;
  loadTrack(Number(button.dataset.index), true);
  closeModal();
});
DOM.modal.addEventListener("click", (e) => {
  if (e.target === DOM.modal) {
    closeModal();
  }
});
DOM.progress.addEventListener("pointerdown", (e) => {
  dragging = true;
  DOM.progress.setPointerCapture(e.pointerId);
  paintProgress(percentFromEvent(e));
});
DOM.progress.addEventListener("pointermove", (e) => {
  if (dragging) {
    paintProgress(percentFromEvent(e));
  }
});
DOM.progress.addEventListener("pointerup", (e) => {
  if (!dragging) return;
  dragging = false;
  const percent = percentFromEvent(e);
  paintProgress(percent);
  seekToPercent(percent);
});
DOM.progress.addEventListener("pointercancel", () => {
  dragging = false;
});
document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  if (e.code === "Space") {
    e.preventDefault();
    togglePlay();
  }
  if (e.code === "Escape") {
    closeModal();
  }
  if (e.code === "ArrowRight") {
    loadTrack(currentIndex + 1, true);
  }
  if (e.code === "ArrowLeft") {
    loadTrack(currentIndex - 1, true);
  }
});
let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    setBackground();
  }, 250);
});
const mediaQuery = window.matchMedia("(max-width: 767px)");
mediaQuery.addEventListener("change", () => {
  setBackground(true);
});
function preconnectPlayer() {
  [
    "https://www.youtube.com",
    "https://i.ytimg.com",
    "https://www.google.com",
    "https://redirector.googlevideo.com",
  ].forEach((href) => {
    const link = document.createElement("link");
    link.rel = "preconnect";
    link.href = href;
    link.crossOrigin = "anonymous";
    document.head.appendChild(link);
  });
}

function boot() {
  preconnectPlayer();
  TRACKS = window.TRACKS || [];
  DOM.video.src = getBackground();
  DOM.video.load();
  DOM.video.play().catch(() => {});
  currentBackground = getBackground();
  paintModeChip();
  const total = TRACKS.length;
  if (DOM.counter) {
    DOM.counter.textContent = `${total} tracks`;
  }
  const trackCount = $("tracksCount");
  if (trackCount) trackCount.textContent = String(total);
  const modalCount = $("modalCount");
  if (modalCount) modalCount.textContent = `${total} songs`;
  loadTrack(0);
  renderTracks();
  updatePlayIcon();
  createPlayer();
}

if (window.TRACKS) {
  boot();
} else {
  const catalogue = document.createElement("script");
  catalogue.src = "tracks.js";
  catalogue.onload = boot;
  document.head.appendChild(catalogue);
}
let journeyStartTime = Date.now();
function updateClockAndDistance() {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  const seconds = String(now.getSeconds()).padStart(2, "0");
  $("realClock").textContent = `${hours}:${minutes}:${seconds}`;
  const elapsedMinutes = Math.floor((Date.now() - journeyStartTime) / 60000);
  $("distance").textContent = `${elapsedMinutes} KM`;
}
updateClockAndDistance();
setInterval(updateClockAndDistance, 1000);
