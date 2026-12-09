/* ---------- Navbar ---------- */

const navToggle = document.querySelector(".nav-toggle");
const navLinks = document.querySelector(".nav-links");

if (navToggle && navLinks) {
  navToggle.addEventListener("click", () => {
    const open = navLinks.classList.toggle("open");
    navToggle.setAttribute("aria-expanded", String(open));
  });
}


/* ---------- Helper ---------- */

function esc(text) {
  const d = document.createElement("div");
  d.textContent = text ?? "";
  return d.innerHTML;
}

function codeTag(code) {
  return (code || "").split("-")[1] || "MET";
}


/* ---------- Gambar instrumen ---------- */

function instrumentImage(item) {
  if (item.image_url) {
    return item.image_url;
  }

  const code = (item.instrument_code || "").toUpperCase();

  const imageMap = {
    WND: "anemometer.png",
    PRS: "barometer.png",
    RNG: "rain_gauge.png",
    TMP: "thermometer_digital.png",
    HYG: "hygrometer.png",
    RAD: "pyranometer.png",
    AWS: "aws.png",
    TST: "thermometer_test.png"
  };

  const prefix = code.split("-")[1];
  const filename = imageMap[prefix];

  return filename
    ? `assets/images/${filename}`
    : null;
}


/* ---------- Kartu instrumen ---------- */

function cardHTML(item) {
  const canBorrow = item.status === "available";

  const borrowHref =
    `borrowing.html?code=${encodeURIComponent(item.instrument_code || "")}`;

  const image = instrumentImage(item);

  const thumb = image
    ? `<img
         src="${esc(image)}"
         alt="Ilustrasi ${esc(item.instrument_name)}"
         loading="lazy"
       >`
    : `<span class="instrument-code-placeholder">
         ${esc(codeTag(item.instrument_code))}
       </span>`;

  return `
    <article class="instrument-card">
      <div class="instrument-thumb"
        aria-hidden="${image ? "false" : "true"}">
        ${thumb}
      </div>

      <div class="instrument-body">
        <span class="instrument-code">
          ${esc(item.instrument_code)}
        </span>

        <h3>${esc(item.instrument_name)}</h3>

        <p class="instrument-meta">
          ${esc(item.brand)} ${esc(item.model)}
          &middot; ${esc(item.category_name)}
        </p>

        <div class="instrument-foot">
          <span class="badge badge--${esc(item.status)}">
            ${esc(STATUS_LABEL[item.status] || item.status)}
          </span>

          ${
            canBorrow
              ? `<a class="btn btn-dark btn-small" href="${borrowHref}">
                   Pinjam
                 </a>`
              : `<span class="btn btn-dark btn-small"
                       aria-disabled="true"
                       style="opacity:0.5; pointer-events:none;">
                   Pinjam
                 </span>`
          }
        </div>
      </div>
    </article>
  `;
}


/* ---------- Halaman Beranda ---------- */

async function initHome() {
  const heroStatus = document.getElementById("hero-status");
  const featured = document.getElementById("featured-grid");

  if (!heroStatus && !featured) return;

  try {
    const items = await getInstruments();

    const count = status =>
      items.filter(item => item.status === status).length;

    if (heroStatus) {
      heroStatus.innerHTML = `
        <li>
          <span>Tersedia</span>
          <strong>${count("available")}</strong>
        </li>

        <li>
          <span>Dipinjam</span>
          <strong>${count("borrowed")}</strong>
        </li>

        <li>
          <span>Perawatan</span>
          <strong>${count("maintenance")}</strong>
        </li>

        <li>
          <span>Terpasang di stasiun</span>
          <strong>${count("deployed")}</strong>
        </li>
      `;
    }

    const totalEl = document.getElementById("stat-total");
    const availableEl = document.getElementById("stat-available");
    const borrowedEl = document.getElementById("stat-borrowed");
    const maintenanceEl = document.getElementById("stat-maintenance");

    if (totalEl) totalEl.textContent = items.length;
    if (availableEl) availableEl.textContent = count("available");
    if (borrowedEl) borrowedEl.textContent = count("borrowed");
    if (maintenanceEl) maintenanceEl.textContent = count("maintenance");

    if (featured) {
      const pick = items
        .filter(item => item.status === "available")
        .slice(0, 4);

      featured.innerHTML = pick.length
        ? pick.map(cardHTML).join("")
        : `<p class="state-msg">Belum ada instrumen tersedia.</p>`;
    }

  } catch (error) {
    console.error("Gagal memuat data beranda:", error);

    if (heroStatus) {
      heroStatus.innerHTML = `
        <li class="status-empty">
          Data belum dapat dimuat. Silakan coba lagi.
        </li>
      `;
    }

    if (featured) {
      featured.innerHTML = `
        <p class="state-msg">
          Data instrumen belum bisa dimuat.
        </p>
      `;
    }
  }
}


/* ---------- Halaman Katalog ---------- */

let catalogItems = [];
let activeCategory = "all";
let catalogInitialized = false;

function renderCategoryChips() {
  const chipsEl = document.getElementById("category-chips");

  if (!chipsEl) return;

  const categories = [
    ...new Set(
      catalogItems.map(item => item.category_name).filter(Boolean)
    )
  ].sort();

  chipsEl.innerHTML =
    `<button type="button" class="chip"
      data-cat="all" aria-pressed="${activeCategory === "all"}">
      Semua
    </button>` +

    categories.map(category => `
      <button
        type="button"
        class="chip"
        data-cat="${esc(category)}"
        aria-pressed="${activeCategory === category}"
      >
        ${esc(category)}
      </button>
    `).join("");
}


function renderCatalog() {
  const grid = document.getElementById("catalog-grid");
  const searchEl = document.getElementById("search");
  const statusEl = document.getElementById("status-filter");
  const countEl = document.getElementById("result-count");

  if (!grid || !searchEl || !statusEl || !countEl) return;

  const keyword = searchEl.value.trim().toLowerCase();
  const status = statusEl.value;

  const shown = catalogItems.filter(item => {
    const searchable = `
      ${item.instrument_name}
      ${item.instrument_code}
      ${item.brand}
      ${item.model}
      ${item.category_name}
    `.toLowerCase();

    return (
      (!keyword || searchable.includes(keyword)) &&
      (activeCategory === "all" ||
        item.category_name === activeCategory) &&
      (status === "all" || item.status === status)
    );
  });

  countEl.textContent =
    `${shown.length} dari ${catalogItems.length} instrumen`;

  grid.innerHTML = shown.length
    ? shown.map(cardHTML).join("")
    : `
      <div class="state-msg">
        Tidak ada instrumen yang cocok.
        Hapus sebagian filter atau ubah kata kunci.
      </div>
    `;
}


async function refreshCatalog() {
  const grid = document.getElementById("catalog-grid");

  if (!grid) return;

  try {
    catalogItems = await getInstruments();

    renderCategoryChips();
    renderCatalog();

  } catch (error) {
    console.error("Gagal memuat katalog:", error);

    grid.innerHTML = `
      <p class="state-msg">
        Data instrumen belum bisa dimuat.
      </p>
    `;
  }
}


function initCatalog() {
  const grid = document.getElementById("catalog-grid");

  if (!grid) return;

  const searchEl = document.getElementById("search");
  const statusEl = document.getElementById("status-filter");
  const chipsEl = document.getElementById("category-chips");
  const resetEl = document.getElementById("reset-filter");

  if (!searchEl || !statusEl || !chipsEl || !resetEl) {
    console.error("Elemen katalog belum lengkap.");
    return;
  }

  // Memasang event listener hanya satu kali.
  if (!catalogInitialized) {

    searchEl.addEventListener("input", renderCatalog);
    statusEl.addEventListener("change", renderCatalog);

    chipsEl.addEventListener("click", event => {
      const button = event.target.closest(".chip");

      if (!button) return;

      activeCategory = button.dataset.cat;

      renderCategoryChips();
      renderCatalog();
    });

    resetEl.addEventListener("click", () => {
      searchEl.value = "";
      statusEl.value = "all";
      activeCategory = "all";

      renderCategoryChips();
      renderCatalog();
    });

    catalogInitialized = true;
  }

  refreshCatalog();
}


/* ---------- Sinkronisasi antar-tab ---------- */

window.addEventListener("storage", event => {
  if (event.key !== STORAGE_KEY) return;

  initHome();
  refreshCatalog();
});


/* ---------- Mini-map Beranda ---------- */

function initHomeMap() {
  const mapElement = document.getElementById("home-map");

  if (!mapElement || typeof L === "undefined") return;

  // Mencegah peta dibuat berulang kali.
  if (mapElement._leaflet_id) return;

  const map = L.map("home-map", {
    scrollWheelZoom: false
  }).setView([-6.8903, 107.6103], 16);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);

  // Koordinat demo AWS. Ganti dengan koordinat aktual
  // setelah lokasi setiap stasiun dikonfirmasi.
  const stations = [
    {
      name: "AWS-001",
      location: "Lapangan Sipil ITB",
      lat: -6.8913,
      lng: 107.6094
    },
    {
      name: "AWS-002",
      location: "Parkiran SBM ITB",
      lat: -6.8888,
      lng: 107.6108
    },
    {
      name: "AWS-003",
      location: "Kolam Intel ITB",
      lat: -6.8903521,
      lng: 107.6103678
    }
  ];

  stations.forEach(station => {
    L.marker([station.lat, station.lng])
      .addTo(map)
      .bindPopup(`
        <strong>${station.name}</strong><br>
        ${station.location}
      `);
  });

  // Memastikan ukuran peta terbaca dengan benar.
  setTimeout(() => map.invalidateSize(), 200);
}

/* ---------- Menjalankan halaman ---------- */

initHome();
initCatalog();