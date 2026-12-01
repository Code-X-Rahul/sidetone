const REPO = "Code-X-Rahul/sidetone";
const RELEASES_URL = `https://github.com/${REPO}/releases/latest`;

document.documentElement.classList.add("js-ready");

const revealItems = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.14, rootMargin: "0px 0px -40px 0px" },
  );
  revealItems.forEach((item) => observer.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add("visible"));
}

// Never leave content hidden if the observer misses an element.
setTimeout(() => {
  revealItems.forEach((item) => item.classList.add("visible"));
}, 1800);

const downloadButtons = {
  linux: document.querySelector('[data-download="linux"]'),
  windows: document.querySelector('[data-download="windows"]'),
  mac: document.querySelector('[data-download="mac"]'),
};

const patterns = {
  linux: /\.AppImage$/i,
  windows: /-win\.exe$/i,
  mac: /\.dmg$/i,
};

const labels = {
  linux: "Linux",
  windows: "Windows",
  mac: "macOS",
};

function detectPlatform() {
  const ua = navigator.userAgent;
  if (/Android|iPhone|iPad|iPod/i.test(ua)) return null;
  if (/Windows/i.test(ua)) return "windows";
  if (/Macintosh|Mac OS X/i.test(ua)) return "mac";
  if (/Linux|X11/i.test(ua)) return "linux";
  return null;
}

function markUnavailable(button, label) {
  if (!button) return;
  button.href = RELEASES_URL;
  button.classList.add("is-disabled");
  button.setAttribute("aria-disabled", "true");
  button.innerHTML = `${label} soon <span aria-hidden="true">·</span>`;
}

function formatVersion(release) {
  const tag = release.tag_name || "Latest release";
  const date = release.published_at
    ? new Date(release.published_at).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";
  return date ? `${tag} · ${date}` : tag;
}

async function loadRelease() {
  const hero = document.getElementById("hero-download");
  const heroLabel = document.getElementById("hero-download-label");
  const version = document.getElementById("download-version");
  const platform = detectPlatform();

  try {
    const response = await fetch(
      `https://api.github.com/repos/${REPO}/releases/latest`,
      { headers: { Accept: "application/vnd.github+json" } },
    );
    if (!response.ok) throw new Error("Release lookup failed");
    const release = await response.json();
    const assets = Array.isArray(release.assets) ? release.assets : [];

    if (version) version.textContent = formatVersion(release);

    for (const [platformKey, button] of Object.entries(downloadButtons)) {
      if (!button) continue;
      const asset = assets.find((item) => patterns[platformKey].test(item.name));
      if (asset) {
        button.href = asset.browser_download_url;
        button.classList.remove("is-disabled");
        button.removeAttribute("aria-disabled");
      } else {
        markUnavailable(button, labels[platformKey]);
      }
    }

    if (platform && downloadButtons[platform]) {
      const button = downloadButtons[platform];
      if (button && !button.classList.contains("is-disabled")) {
        hero.href = button.href;
        heroLabel.textContent = `Download for ${labels[platform]}`;
      }
    }
  } catch {
    if (version) version.textContent = "Latest release on GitHub";
    for (const [platformKey, button] of Object.entries(downloadButtons)) {
      if (!button) continue;
      if (platformKey === "mac") {
        markUnavailable(button, "macOS");
      }
    }
  }
}

loadRelease();
