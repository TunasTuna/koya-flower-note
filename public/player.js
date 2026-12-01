(() => {
  const slot = document.querySelector(".player-slot");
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
  }

  function updateMediaSession() {
    if (!audio || !("mediaSession" in navigator) || !("MediaMetadata" in window)) return;
    const track = tracks[current];
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      artwork: [{ src: cover.src }],
    });
  }

  function updateTrack() {
    const track = tracks[current];
    title.textContent = track.title;
    artist.textContent = track.artist;
    cover.src = track.cover || defaultCover;
    if (track.accent && CSS.supports("color", track.accent)) slot.style.setProperty("--track-accent", track.accent);
    else slot.style.removeProperty("--track-accent");
    rows.forEach((button, index) => {
      if (index === current) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
      button.firstElementChild.textContent = index === current ? "♪" : "›";
    });
    updateMediaSession();
    syncPlayback();
  }

  function play() {
    if (!tracks.length) return;
    if (!audio) createAudio();
    if (audio.error) audio.load();
    const request = ++playRequest;
    const result = audio.play();
    result?.catch((error) => {
      if (request !== playRequest || error.name === "AbortError") return;
      showStatus(error.name === "NotAllowedError" ? "Tap Play to resume." : "Couldn’t play this track. Tap Play to retry.");
      syncPlayback();
    });
  }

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
    audio.src = tracks[current].audio;
    audio.addEventListener("timeupdate", updateProgress);
    audio.addEventListener("durationchange", () => setDuration(current, audio.duration));
    audio.addEventListener("play", syncPlayback);
    audio.addEventListener("pause", () => {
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
    preloadOtherMetadata();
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
  cover.addEventListener("error", () => { if (cover.src !== defaultCover) cover.src = defaultCover; });

  function localAsset(path) {
    const asset = new URL(path, document.baseURI);
    if (asset.origin !== location.origin) throw new Error("Use a local asset path.");
    return asset.href;
  }

  function createTrackRow(track, index) {
    const button = document.createElement("button");
    button.className = "track";
    button.type = "button";
    const mark = document.createElement("span");
    mark.className = "track-mark";
    mark.setAttribute("aria-hidden", "true");
    const details = document.createElement("span");
    details.className = "track-text";
    const name = document.createElement("strong");
    name.textContent = track.title;
    const credit = document.createElement("small");
    credit.textContent = track.artist;
    details.append(name, credit);
    const length = document.createElement("span");
    length.className = "track-time";
    button.append(mark, details, length);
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
        ...track, audio: localAsset(track.audio), cover: track.cover ? localAsset(track.cover) : "",
      }));
      try {
        const saved = Number(localStorage.getItem(storeKey));
        if (Number.isInteger(saved) && saved >= 0 && saved < tracks.length) current = saved;
      } catch {}
      rows = tracks.map(createTrackRow);
      updateTrack();
      setReady(true);
    })
    .catch(() => showStatus("Couldn’t load the track list. Check tracks.json and reload."));
})();
