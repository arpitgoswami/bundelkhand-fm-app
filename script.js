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
/* ---------- YouTube player state ---------- */
const YT = {
  player: null,
  ready: false,
  playing: false,
  pending: null,
  timer: null,
  errorStreak: 0,
};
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
      ? '<i class="fa-solid fa-circle-pause text-[2.4rem] text-signal"></i>'
      : '<i class="fa-solid fa-circle-play text-[2.4rem] text-signal"></i>';
  });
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
  if (!YT.ready || !YT.player) return;
  let duration = 0;
  let current = 0;
  try {
    duration = YT.player.getDuration() || 0;
    current = YT.player.getCurrentTime() || 0;
  } catch (_) {
    return;
  }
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
  DOM.current.textContent = "0:00";
  DOM.duration.textContent = "0:00";
  DOM.fill.style.width = "0%";
  renderTracks(DOM.search.value);
  updatePlayIcon();
  if (!YT.ready || !YT.player) {
    YT.pending = { index: currentIndex, autoplay };
    return;
  }
  try {
    if (autoplay) {
      YT.player.loadVideoById(track.yt);
      YT.playing = true;
      startProgress();
    } else {
      YT.player.cueVideoById(track.yt);
      YT.playing = false;
      stopProgress();
    }
  } catch (_) {
    /* ignore */
  }
  updatePlayIcon();
}
function togglePlay() {
  if (!TRACKS.length) return;
  if (!YT.ready || !YT.player) {
    YT.pending = { index: currentIndex, autoplay: true };
    ensureYtApi();
    return;
  }
  try {
    if (YT.playing) {
      YT.player.pauseVideo();
      YT.playing = false;
      stopProgress();
      updateProgressUi();
    } else {
      YT.player.playVideo();
      YT.playing = true;
      startProgress();
    }
  } catch (_) {
    /* ignore */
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
    DOM.list.innerHTML = `
      <div class="py-8 text-center font-mono text-[8px] tracking-[.1em] text-white/30">
        NO TRACK FOUND
      </div>
    `;
    return;
  }
  DOM.list.innerHTML = tracks
    .map((track) => {
      const active = track.index === currentIndex;
      return `
        <button
          data-index="${track.index}"
          class="track-item flex w-full items-center justify-between gap-4 rounded border px-3 py-3 text-left ${
            active ? "border-signal/30 bg-signal/10" : "border-transparent"
          }"
        >
          <div class="min-w-0">
            <div class="truncate font-display text-[17px] leading-none ${
              active ? "text-signal" : "text-white"
            }">
              ${track.title}
            </div>
            <div class="mt-1 truncate font-mono text-[8px] tracking-widest ${
              active ? "text-signal/70" : "text-white/40"
            }">
              ${track.artist}
            </div>
          </div>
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
function setMode(next) {
  mode = next;
  setBackground(true);
  DOM.modeBtn.innerHTML =
    mode === "night"
      ? '<i class="fa-solid fa-sun mr-1"></i> Day'
      : '<i class="fa-solid fa-moon mr-1"></i> Night';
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
    DOM.rainBtn.classList.add(
      "border-signal/50",
      "bg-signal/15",
      "text-signal",
    );
  } else {
    DOM.rain.classList.add("hidden");
    DOM.rainBtn.classList.remove(
      "border-signal/50",
      "bg-signal/15",
      "text-signal",
    );
  }
}
/* ---------- seek ---------- */
function percentFromEvent(e) {
  const rect = DOM.progress.getBoundingClientRect();
  const x = e.clientX - rect.left;
  return Math.max(0, Math.min(1, x / rect.width));
}
function paintProgress(percent) {
  DOM.fill.style.width = `${percent * 100}%`;
  if (!YT.ready || !YT.player) return;
  let duration = 0;
  try {
    duration = YT.player.getDuration() || 0;
  } catch (_) {
    return;
  }
  if (duration > 0) {
    DOM.current.textContent = formatTime(percent * duration);
  }
}
function seekToPercent(percent) {
  if (!YT.ready || !YT.player) return;
  try {
    const duration = YT.player.getDuration() || 0;
    if (duration > 0) {
      YT.player.seekTo(percent * duration, true);
    }
  } catch (_) {
    /* ignore */
  }
}
/* ---------- YouTube IFrame API ---------- */
function onYtReady() {
  YT.ready = true;
  const pending = YT.pending;
  YT.pending = null;
  if (pending) {
    loadTrack(pending.index, pending.autoplay);
  } else {
    loadTrack(currentIndex, false);
  }
}
function onYtStateChange(event) {
  const YTState = window.YT && window.YT.PlayerState;
  if (!YTState) return;
  if (event.data === YTState.PLAYING) {
    YT.playing = true;
    YT.errorStreak = 0;
    updatePlayIcon();
    startProgress();
    updateProgressUi();
  } else if (event.data === YTState.PAUSED) {
    YT.playing = false;
    updatePlayIcon();
    stopProgress();
    updateProgressUi();
  } else if (event.data === YTState.ENDED) {
    YT.playing = false;
    updatePlayIcon();
    stopProgress();
    updateProgressUi();
    loadTrack(currentIndex + 1, true);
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
function createYtPlayer() {
  if (YT.player || !window.YT || typeof window.YT.Player !== "function") return;
  let host = document.getElementById("yt-player");
  if (!host) {
    host = document.createElement("div");
    host.id = "yt-player";
    host.setAttribute("aria-hidden", "true");
    host.style.cssText =
      "position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;";
    document.body.appendChild(host);
  }
  const playerVars = {
    autoplay: 0,
    controls: 0,
    disablekb: 1,
    fs: 0,
    modestbranding: 1,
    rel: 0,
    playsinline: 1,
  };
  if (
    window.location.protocol === "http:" ||
    window.location.protocol === "https:"
  ) {
    playerVars.origin = window.location.origin;
  }
  YT.player = new window.YT.Player("yt-player", {
    width: "200",
    height: "200",
    videoId: TRACKS[0].yt,
    playerVars,
    events: {
      onReady: onYtReady,
      onStateChange: onYtStateChange,
      onError: onYtError,
    },
  });
}
function ensureYtApi() {
  if (window.YT && typeof window.YT.Player === "function") {
    createYtPlayer();
    return;
  }
  const prev = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = function onYouTubeIframeAPIReady() {
    if (typeof prev === "function") prev();
    createYtPlayer();
  };
  if (document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
    return;
  }
  const tag = document.createElement("script");
  tag.src = "https://www.youtube.com/iframe_api";
  tag.async = true;
  document.head.appendChild(tag);
}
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
function boot() {
  TRACKS = window.TRACKS || [];
  DOM.video.src = getBackground();
  DOM.video.load();
  DOM.video.play().catch(() => {});
  currentBackground = getBackground();
  loadTrack(0);
  renderTracks();
  updatePlayIcon();
  ensureYtApi();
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
