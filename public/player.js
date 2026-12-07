(() => {
  const INTRO_LABEL = "Tap to open :)";
  const slot = document.querySelector(".player-slot");
  const main = document.querySelector("main");
  const intro = document.querySelector(".intro-gate");
  const introStatus = intro.querySelector(".intro-status");
  intro.querySelector(".intro-text").textContent = INTRO_LABEL;
  intro.setAttribute("aria-label", INTRO_LABEL);
  const ios = /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const select = (selector) => slot.querySelector(selector);
  const toggle = select(".player-toggle");
  const plays = [...slot.querySelectorAll(".play")];
  const previous = select(".previous");
  const next = select(".next");
  const seek = select(".seek");
  const playlist = select(".playlist");
  const status = select(".player-status");
  const cover = select(".cover img");
  const title = select(".strip strong");
  const artist = select(".strip small");
  const [elapsed, total] = slot.querySelectorAll(".seek-labels span");
  const defaultCover = new URL("assets/placeholder-cover.png", location.href).href;
  const storeKey = "koya-flower-track";
  const durations = [0, 0, 0];
  let tracks = [];
  let rows = [];
  let current = 0;
  let audio;
  let playRequest = 0;
  let dragging = false;
  let unlocking = false;
  let firstPlayback = true;
  let fadeFrame = 0;

  function format(seconds) {
    const whole = Math.floor(Number.isFinite(seconds) ? seconds : 0);
    return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
  }

  function showStatus(text = "") {
    status.textContent = text;
    status.hidden = !text;
  }

  function setReady(ready) {
    [previous, next, ...plays].forEach((button) => { button.disabled = !ready; });
  }

  function setExpanded(expanded) {
    slot.classList.toggle("expanded", expanded);
    slot.classList.toggle("collapsed", !expanded);
    toggle.classList.toggle("fold", expanded);
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.setAttribute("aria-label", expanded ? "Collapse music player" : "Expand music player");
    select("#player-details").hidden = !expanded;
    playlist.hidden = !expanded;
  }

  function updateProgress() {
    const duration = audio && Number.isFinite(audio.duration) ? audio.duration : durations[current];
    const time = audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    seek.max = String(duration);
    seek.disabled = !audio || !Number.isFinite(audio.duration);
    if (!dragging) seek.value = String(Math.min(time, duration));
    const position = Number(seek.value);
    elapsed.textContent = format(position);
    total.textContent = format(duration);
    seek.setAttribute("aria-valuetext", format(position) + " of " + format(duration));
    seek.style.setProperty("--seek-value", (duration ? position / duration * 100 : 0) + "%");
  }

  function syncPlayback() {
    const playing = Boolean(audio && !audio.paused && !audio.ended);
    for (const button of plays) {
      button.setAttribute("aria-label", playing ? "Pause" : "Play");
      button.firstElementChild.className = playing ? "pause-bars" : "triangle";
    }
    if ("mediaSession" in navigator && audio) {
      navigator.mediaSession.playbackState = playing ? "playing" : "paused";
    }
    updateProgress();
    const track = tracks[current];
    if (track) document.dispatchEvent(new CustomEvent("koya:music", { detail: {
      index: current, mood: track.mood, bpm: track.bpm, playing,
      position: () => audio?.currentTime ?? 0,
    } }));
  }

  function updateMediaSession() {
    if (!audio || !("mediaSession" in navigator) || !("MediaMetadata" in window)) return;
    const track = tracks[current];
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      artwork: track.artwork.length ? track.artwork : [{ src: track.cover || defaultCover }],
    });
  }

  function updateTrack() {
    const track = tracks[current];
    title.textContent = track.title;
    artist.textContent = track.artist;
    setCover(cover, track);
    if (track.accent && CSS.supports("color", track.accent)) slot.style.setProperty("--track-accent", track.accent);
    else slot.style.removeProperty("--track-accent");
    rows.forEach((button, index) => {
      if (index === current) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    });
    updateMediaSession();
    syncPlayback();
  }

  function showIntro() {
    intro.hidden = false;
    main.inert = true;
    intro.focus();
  }

  function closeIntro() {
    const restoreFocus = document.activeElement === intro;
    main.inert = false;
    intro.classList.add("leaving");
    if (restoreFocus) select(".compact-play").focus();
    const finish = () => { intro.hidden = true; };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) finish();
    else setTimeout(finish, 240);
  }

  function fadeIn() {
    if (ios) return;
    const start = performance.now();
    const initial = audio.volume;
    function step(now) {
      if (audio.paused) return;
      const ratio = Math.min((now - start) / 1500, 1);
      audio.volume = initial + (1 - initial) * ratio;
      if (ratio < 1) fadeFrame = requestAnimationFrame(step);
    }
    fadeFrame = requestAnimationFrame(step);
  }

  function play(autostart = false) {
    if (!tracks.length) return Promise.resolve(false);
    if (!audio) createAudio();
    if (audio.error) audio.load();
    const request = ++playRequest;
    // No async work before play(). On the gate path this runs inside the gesture.
    return audio.play().then(() => {
      if (request !== playRequest) return false;
      if (firstPlayback) {
        firstPlayback = false;
        fadeIn();
      }
      return true;
    }, (error) => {
      if (request !== playRequest || error.name === "AbortError") return false;
      if (autostart && error.name === "NotAllowedError") showIntro();
      else showStatus(error.name === "NotAllowedError" ? "Tap Play to resume." : "Couldn’t play this track. Tap Play to retry.");
      syncPlayback();
      return false;
    });
  }

  function unlock(event) {
    if (event.type === "touchend") event.preventDefault();
    if (unlocking || intro.hidden || intro.classList.contains("leaving")) return;
    unlocking = true;
    introStatus.hidden = true;
    play().then((started) => {
      unlocking = false;
      if (started) closeIntro();
      else {
        introStatus.textContent = "Couldn’t start the music. Tap to retry.";
        introStatus.hidden = false;
      }
    });
  }

  intro.addEventListener("click", unlock);
  intro.addEventListener("touchend", unlock, { passive: false });

  function selectTrack(index, resume = Boolean(audio && !audio.paused)) {
    if (!tracks.length) return;
    current = (index + tracks.length) % tracks.length;
    try { localStorage.setItem(storeKey, String(current)); } catch {}
    if (audio) {
      playRequest++;
      audio.src = tracks[current].audio;
      audio.load();
    }
    showStatus("");
    updateTrack();
    if (resume && audio) play();
  }

  function seekTo(value) {
    if (!audio || !Number.isFinite(audio.duration)) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration, value));
    updateProgress();
  }

  function setupMediaSession() {
    if (!("mediaSession" in navigator)) return;
    const actions = {
      play,
      pause: () => audio.pause(),
      previoustrack: () => selectTrack(current - 1),
      nexttrack: () => selectTrack(current + 1),
      seekto: (event) => seekTo(event.seekTime),
      seekbackward: (event) => seekTo(audio.currentTime - (event.seekOffset || 10)),
      seekforward: (event) => seekTo(audio.currentTime + (event.seekOffset || 10)),
    };
    for (const [action, handler] of Object.entries(actions)) {
      try { navigator.mediaSession.setActionHandler(action, handler); } catch {}
    }
    updateMediaSession();
  }

  function setDuration(index, duration) {
    if (!Number.isFinite(duration)) return;
    durations[index] = duration;
    rows[index].lastElementChild.textContent = format(duration);
    if (index === current) updateProgress();
  }

  function preloadOtherMetadata() {
    tracks.forEach((track, index) => {
      if (index === current) return;
      const probe = new Audio();
      probe.preload = "metadata";
      const release = () => {
        probe.removeAttribute("src");
        probe.load();
      };
      probe.addEventListener("loadedmetadata", () => {
        setDuration(index, probe.duration);
        release();
      }, { once: true });
      probe.addEventListener("error", release, { once: true });
      probe.src = track.audio;
    });
  }

  function createAudio() {
    audio = new Audio();
    audio.preload = "metadata";
    if (!ios) audio.volume = .15;
    audio.src = tracks[current].audio;
    audio.addEventListener("timeupdate", updateProgress);
    audio.addEventListener("durationchange", () => setDuration(current, audio.duration));
    audio.addEventListener("play", syncPlayback);
    audio.addEventListener("pause", () => {
      cancelAnimationFrame(fadeFrame);
      if (!ios && !firstPlayback) audio.volume = 1;
      if (!audio.error) showStatus("");
      syncPlayback();
    });
    audio.addEventListener("playing", () => { showStatus(""); syncPlayback(); });
    for (const event of ["waiting", "stalled"]) {
      audio.addEventListener(event, () => {
        if (!audio.paused) showStatus("Loading audio…");
      });
    }
    audio.addEventListener("error", () => {
      showStatus("Couldn’t load this track. Tap Play to retry.");
      syncPlayback();
    });
    audio.addEventListener("ended", () => selectTrack(current + 1, true));
    setupMediaSession();
    audio.addEventListener("loadedmetadata", preloadOtherMetadata, { once: true });
  }

  toggle.addEventListener("click", () => setExpanded(toggle.getAttribute("aria-expanded") !== "true"));
  previous.addEventListener("click", () => selectTrack(current - 1));
  next.addEventListener("click", () => selectTrack(current + 1));
  for (const button of plays) {
    button.addEventListener("click", () => {
      if (audio && !audio.paused) audio.pause();
      else play();
    });
  }
  seek.addEventListener("pointerdown", () => { dragging = true; });
  seek.addEventListener("input", () => seekTo(Number(seek.value)));
  function endSeek() { dragging = false; updateProgress(); }
  seek.addEventListener("change", endSeek);
  seek.addEventListener("pointercancel", endSeek);
  window.addEventListener("pointerup", endSeek);
  function setCover(image, track) {
    image.alt = "Cover for " + track.title;
    if (track.artwork.length) {
      image.srcset = track.artwork.map(({ src, sizes }) => src + " " + sizes.split("x")[0] + "w").join(", ");
    } else {
      image.removeAttribute("srcset");
    }
    image.src = track.cover || defaultCover;
  }

  function coverFallback(image) {
    image.addEventListener("error", () => {
      image.removeAttribute("srcset");
      if (image.src !== defaultCover) image.src = defaultCover;
    });
  }

  cover.sizes = "52px";
  coverFallback(cover);

  function localAsset(path) {
    const asset = new URL(path, document.baseURI);
    if (asset.origin !== location.origin) throw new Error("Use a local asset path.");
    return asset.href;
  }

  function createTrackRow(track, index) {
    const button = document.createElement("button");
    button.className = "track";
    button.type = "button";
    const artwork = document.createElement("img");
    artwork.className = "track-cover";
    artwork.width = 34;
    artwork.height = 34;
    artwork.loading = "lazy";
    artwork.sizes = "34px";
    coverFallback(artwork);
    setCover(artwork, track);
    const details = document.createElement("span");
    details.className = "track-text";
    const name = document.createElement("strong");
    name.textContent = track.title;
    const credit = document.createElement("small");
    credit.textContent = track.artist;
    details.append(name, credit);
    const length = document.createElement("span");
    length.className = "track-time";
    button.append(artwork, details, length);
    button.addEventListener("click", () => selectTrack(index));
    playlist.append(button);
    return button;
  }

  setReady(false);
  setExpanded(false);
  fetch("tracks.json")
    .then((response) => {
      if (!response.ok) throw new Error("Track list unavailable.");
      return response.json();
    })
    .then((data) => {
      if (!Array.isArray(data) || data.length !== 3 ||
          data.some((track) => !track || ![track.title, track.artist, track.audio].every((value) => typeof value === "string" && value.trim()))) {
        throw new Error("tracks.json must contain exactly three tracks with a title, artist, and audio path.");
      }
      tracks = data.map((track) => ({
        ...track,
        audio: localAsset(track.audio),
        cover: track.cover ? localAsset(track.cover) : "",
        artwork: Object.entries(track.coverSizes || {}).map(([px, path]) => ({
          src: localAsset(path), sizes: px + "x" + px,
        })),
      }));
      rows = tracks.map(createTrackRow);
      updateTrack();
      setReady(true);
      play(true);
    })
    .catch(() => showStatus("Couldn’t load the track list. Check tracks.json and reload."));
})();
