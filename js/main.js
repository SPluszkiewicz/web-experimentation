(function () {
  const headerToggle = document.querySelector("[data-nav-toggle]");
  const nav = document.querySelector("[data-nav]");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const story = document.querySelector("[data-story]");
  const chapters = Array.from(story.querySelectorAll("[data-chapter]"));
  const bar = story.querySelector("[data-bar]");
  const hint = story.querySelector("[data-hint]");
  const reel = story.querySelector("[data-reel]");
  const marks = Array.from(story.querySelectorAll("[data-mark]"));
  const shots = Array.from(story.querySelectorAll("[data-shot]")).map((shot) => {
    const count = Number(shot.dataset.count || 0);
    return {
      name: shot.dataset.shot,
      node: shot,
      seq: shot.dataset.seq,
      canvas: shot.querySelector("[data-canvas]"),
      ctx: null,
      frames: Array.from({ length: count }, () => null)
    };
  });

  const blend = 0.09;

  headerToggle.addEventListener("click", () => {
    const open = headerToggle.getAttribute("aria-expanded") === "true";
    headerToggle.setAttribute("aria-expanded", String(!open));
    headerToggle.querySelector(".sr-only").textContent = open ? "Ouvrir le menu" : "Fermer le menu";
    nav.classList.toggle("is-open", !open);
  });
  nav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      headerToggle.setAttribute("aria-expanded", "false");
      nav.classList.remove("is-open");
    });
  });

  function show(chapters, index) {
    chapters.forEach((chapter, i) => {
      const on = i === index;
      chapter.classList.toggle("is-on", on);
      chapter.inert = !on;
    });
  }

  function chapterAt(chapters, progress) {
    let index = 0;
    chapters.forEach((chapter, i) => {
      if (progress >= Number(chapter.dataset.from || 0)) index = i;
    });
    return index;
  }

  function clamp01(value) {
    return Math.min(1, Math.max(0, value));
  }

  function windowOpacity(progress, start, end) {
    if (progress <= start - blend || progress >= end + blend) return 0;
    if (progress < start) return (progress - (start - blend)) / blend;
    if (progress > end) return (end + blend - progress) / blend;
    return 1;
  }

  function localOf(name, progress) {
    if (name === "terrain") return clamp01((progress - 0.23) / 0.48);
    if (progress < 0.5) return clamp01(progress / 0.26);
    return clamp01(0.64 + ((progress - 0.57) / 0.35) * 0.36);
  }

  function opacityOf(name, progress) {
    if (name === "terrain") return windowOpacity(progress, 0.32, 0.62);
    if (progress <= 0.32) return 1;
    if (progress < 0.57) return 0;
    if (progress <= 0.92) return 1;
    return windowOpacity(progress, 0.57, 0.92);
  }

  function frameImage(state, index) {
    const existing = state.frames[index];
    if (existing) return existing;
    const image = new Image();
    image.decoding = "async";
    image.src = state.seq + "/f" + String(index + 1).padStart(3, "0") + ".jpg";
    state.frames[index] = image;
    return image;
  }

  function warm(state, progress) {
    const n = state.frames.length;
    if (!n) return;
    const exact = clamp01(progress) * (n - 1);
    const start = Math.max(0, Math.floor(exact) - 2);
    const end = Math.min(n - 1, Math.floor(exact) + 36);
    for (let index = start; index <= end; index++) frameImage(state, index);
  }

  function fit(state) {
    const canvas = state.canvas;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(state.node.clientWidth * dpr));
    const height = Math.max(1, Math.round(state.node.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      state.ctx = null;
    }
    if (!state.ctx) state.ctx = canvas.getContext("2d", { alpha: false });
  }

  function drawCover(ctx, image) {
    const width = ctx.canvas.width;
    const height = ctx.canvas.height;
    const imageRatio = image.naturalWidth / image.naturalHeight;
    const canvasRatio = width / height;
    let sx = 0;
    let sy = 0;
    let sw = image.naturalWidth;
    let sh = image.naturalHeight;
    if (imageRatio > canvasRatio) {
      sw = sh * canvasRatio;
      sx = (image.naturalWidth - sw) / 2;
    } else {
      sh = sw / canvasRatio;
      sy = (image.naturalHeight - sh) / 2;
    }
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
  }

  function paint(state, progress) {
    const n = state.frames.length;
    fit(state);
    if (!n || !state.ctx) return;
    const exact = clamp01(progress) * (n - 1);
    const i = Math.min(n - 2, Math.floor(exact));
    const frac = exact - i;
    const current = frameImage(state, i);
    const next = frameImage(state, i + 1);
    if (!current.complete || !current.naturalWidth) return;
    state.ctx.globalAlpha = 1;
    drawCover(state.ctx, current);
    if (next.complete && next.naturalWidth && frac > 0.001) {
      state.ctx.globalAlpha = frac;
      drawCover(state.ctx, next);
    }
  }

  function placeMarks() {
    const total = story.offsetHeight - window.innerHeight;
    marks.forEach((mark) => {
      mark.style.top = (Number(mark.dataset.mark || 0) * Math.max(total, 0)) + "px";
    });
  }

  function readProgress() {
    const rect = story.getBoundingClientRect();
    const total = story.offsetHeight - window.innerHeight;
    const scrolled = Math.min(Math.max(-rect.top, 0), Math.max(total, 0));
    return total > 0 ? scrolled / total : 0;
  }

  function render(progress) {
    shots.forEach((state) => {
      const opacity = opacityOf(state.name, progress);
      state.node.style.opacity = String(opacity);
      const local = localOf(state.name, progress);
      warm(state, local);
      if (opacity > 0.001) paint(state, local);
    });
    if (bar) bar.style.width = (progress * 100) + "%";
    if (hint) hint.hidden = progress > 0.03;
    const index = chapterAt(chapters, progress);
    show(chapters, index);
    if (reel) {
      reel.textContent = String(index + 1).padStart(2, "0") + "  /  " + String(chapters.length).padStart(2, "0");
    }
  }

  if (reduce) {
    chapters.forEach((chapter) => {
      chapter.inert = false;
    });
    const road = shots.find((state) => state.name === "road");
    if (road) {
      road.node.style.opacity = "1";
      paint(road, 0);
    }
  } else {
    let shown = readProgress();
    let last = performance.now();
    let running = false;
    let snapUntil = 0;
    placeMarks();
    const schedule = () => {
      if (document.hidden) window.setTimeout(() => tick(performance.now()), 16);
      else requestAnimationFrame(tick);
    };
    const kick = () => {
      if (running) return;
      running = true;
      last = performance.now();
      schedule();
    };
    const armSnap = () => {
      snapUntil = performance.now() + 700;
      kick();
    };
    function tick(now) {
      const dt = Math.min(0.034, (now - last) / 1000);
      last = now;
      const target = readProgress();
      const gap = target - shown;
      const distance = Math.abs(gap);
      if (now < snapUntil) shown = target;
      else if (distance > 0.00012) {
        const rate = distance < 0.012 ? 0.05 + distance * 4 : 0.13;
        shown += Math.sign(gap) * Math.min(distance, rate * dt);
      } else shown = target;
      render(shown);
      if (Math.abs(target - shown) > 0.00012) schedule();
      else running = false;
    }
    window.addEventListener("resize", () => {
      placeMarks();
      kick();
    });
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("hashchange", armSnap);
    document.querySelectorAll("a[href^='#']").forEach((link) => {
      link.addEventListener("click", armSnap);
    });
    shots.forEach((state) => {
      const first = frameImage(state, 0);
      if (!first.complete) first.addEventListener("load", kick, { once: true });
    });
    render(shown);
    kick();
  }

  const form = document.getElementById("demo-form");
  const error = form.querySelector("[data-form-error]");
  const success = form.querySelector("[data-success]");
  const successCopy = form.querySelector("[data-success-copy]");

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    error.hidden = true;
    const data = new FormData(form);
    let invalid = null;
    ["nom", "email", "org", "usage"].forEach((name) => {
      const field = form.elements[name];
      const value = String(data.get(name) || "").trim();
      const badEmail = name === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
      const bad = value === "" || badEmail;
      field.setAttribute("aria-invalid", String(bad));
      if (bad && !invalid) invalid = field;
    });
    if (invalid) {
      error.hidden = false;
      error.textContent = "Indiquez un nom, un email professionnel, une organisation et un cas d'usage.";
      invalid.focus();
      return;
    }
    const nom = String(data.get("nom")).trim();
    const org = String(data.get("org")).trim();
    const usage = String(data.get("usage")).trim();
    const message = String(data.get("message") || "").trim();
    successCopy.textContent = nom + ", l'aperçu retient un échange pour " + org + " sur " + usage.toLowerCase() + (message ? ". " + message : ".");
    Array.from(form.children).forEach((child) => {
      if (child !== success) child.hidden = true;
    });
    success.hidden = false;
  });
})();
