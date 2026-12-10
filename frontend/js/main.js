/* ==========================================================
   JAVASCRIPT UTAMA PINJAMINSTRU (halaman publik)
   Dimuat setelah js/mock-data.js dan js/api.js.
   ========================================================== */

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
  return d.innerHTML.replace(/"/g, "&quot;");
}

function codeTag(code) {
  return (code || "").split("-")[1] || "MET";
}

function instrumentImage(item) {
  return item.image_url || null;
}

/* Gambar instrumen, atau kode kategori jika belum ada ilustrasi. */
function thumbHTML(item) {
  const image = instrumentImage(item);

  return image
    ? `<img src="${esc(image)}" alt="Ilustrasi ${esc(item.generic_name)}" loading="lazy">`
    : `<span class="instrument-code-placeholder">${esc(codeTag(item.instrument_code))}</span>`;
}

function formatDateTimeID(iso) {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) return "-";

  const text = date.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });

  return `${text.replace(/\./g, ".")} WIB`;
}


/* ---------- Dialog (popup di tengah layar) ---------- */

function openDialog(html, options = {}) {
  const previous = document.activeElement;

  const overlay = document.createElement("div");
  overlay.className = "dlg-overlay";
  overlay.innerHTML = `
    <div class="dlg ${options.wide ? "dlg--wide" : ""}"
         role="dialog" aria-modal="true" aria-labelledby="dlg-title"
         tabindex="-1">
      ${html}
    </div>
  `;

  document.body.appendChild(overlay);
  document.body.classList.add("dlg-open");

  const dialog = overlay.querySelector(".dlg");

  function close() {
    document.removeEventListener("keydown", onKey);
    overlay.remove();

    if (!document.querySelector(".dlg-overlay")) {
      document.body.classList.remove("dlg-open");
    }

    if (previous && typeof previous.focus === "function") {
      previous.focus();
    }

    if (typeof options.onClose === "function") {
      options.onClose();
    }
  }

  function onKey(event) {
    if (event.key === "Escape") {
      close();
      return;
    }

    if (event.key !== "Tab") return;

    const focusable = [...dialog.querySelectorAll(
      "a[href], button:not([disabled]), input, select, textarea"
    )];

    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  overlay.addEventListener("click", event => {
    if (event.target === overlay) close();
  });

  overlay.querySelectorAll("[data-dlg-close]").forEach(button => {
    button.addEventListener("click", close);
  });

  document.addEventListener("keydown", onKey);

  const target = dialog.querySelector("[data-dlg-focus]") || dialog;
  target.focus();

  return close;
}

const DIALOG_ICONS = {
  success: `<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor"
        stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  error: `<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
      <path d="M12 6v7M12 17.5v.5" fill="none" stroke="currentColor"
        stroke-width="2.6" stroke-linecap="round"/>
    </svg>`
};

/* Pesan konfirmasi di tengah layar, pengganti alert() bawaan browser. */
function showNotice({ title, message, tone = "success", button = "OK", onClose }) {
  return openDialog(`
    <div class="dlg-body dlg-body--center">
      <span class="dlg-icon dlg-icon--${tone}">${DIALOG_ICONS[tone] || DIALOG_ICONS.success}</span>
      <h2 class="dlg-title" id="dlg-title">${esc(title)}</h2>
      <p class="dlg-text">${esc(message)}</p>
    </div>
    <div class="dlg-actions dlg-actions--center">
      <button type="button" class="btn btn-primary" data-dlg-close data-dlg-focus>
        ${esc(button)}
      </button>
    </div>
  `, { onClose });
}


/* ---------- Kartu instrumen ---------- */

function cardHTML(item) {
  const canBorrow = item.status === "available";

  const borrowHref =
    `borrowing.html?code=${encodeURIComponent(item.instrument_code || "")}`;

  const meta = [brandModel(item), item.category_name]
    .filter(Boolean)
    .join(" · ");

  return `
    <article class="instrument-card">
      <div class="instrument-thumb" aria-hidden="${instrumentImage(item) ? "false" : "true"}">
        ${thumbHTML(item)}
      </div>

      <div class="instrument-body">
        <span class="instrument-code">${esc(item.instrument_code)}</span>

        <h3>${esc(item.generic_name)}</h3>

        <p class="instrument-meta">${esc(meta)}</p>

        <div class="instrument-foot">
          <span class="badge badge--${esc(item.status)}">
            ${esc(STATUS_LABEL[item.status] || item.status)}
          </span>

          <div class="card-actions">
            <button type="button" class="btn btn-outline btn-small"
              data-detail="${esc(item.instrument_code)}">
              Detail
            </button>

            ${
              canBorrow
                ? `<a class="btn btn-dark btn-small" href="${borrowHref}">Pinjam</a>`
                : `<span class="btn btn-dark btn-small" aria-disabled="true">Pinjam</span>`
            }
          </div>
        </div>
      </div>
    </article>
  `;
}


/* ---------- Detail instrumen (nama generik dan spesifik) ---------- */

function detailRows(item) {
  const manual = item.has_manual === true
    ? "Ada"
    : item.has_manual === false ? "Tidak ada" : null;

  const place = [item.location_name, item.position]
    .filter(Boolean)
    .join(", ");

  return [
    ["Kode instrumen", item.instrument_code],
    ["Nomor inventaris", item.inventory_no],
    ["Merek", item.brand],
    ["Model", item.model],
    ["Tahun perolehan", item.acquisition_year],
    ["Lokasi", place],
    ["Kondisi", CONDITION_LABEL[item.condition] || item.condition],
    ["Buku manual", manual],
    ["Keterangan", item.notes]
  ].filter(([, value]) => value !== null && value !== undefined && value !== "");
}

function openDetail(code) {
  const item = catalogItems.find(entry => entry.instrument_code === code);

  if (!item) return;

  const canBorrow = item.status === "available";
  const image = instrumentImage(item);

  const rows = detailRows(item).map(([label, value]) => `
    <div class="idet-row">
      <dt>${esc(label)}</dt>
      <dd>${esc(value)}</dd>
    </div>
  `).join("");

  openDialog(`
    <button type="button" class="dlg-x" data-dlg-close aria-label="Tutup">&times;</button>

    <div class="idet-head">
      <div class="idet-thumb">${thumbHTML(item)}</div>

      <div class="idet-main">
        <p class="idet-cat">${esc(item.category_name)}</p>
        <h2 class="dlg-title" id="dlg-title">${esc(item.generic_name)}</h2>
        <p class="idet-specific">${esc(item.instrument_name)}</p>
        <p class="idet-desc">${esc(item.description)}</p>
        <span class="badge badge--${esc(item.status)}">
          ${esc(STATUS_LABEL[item.status] || item.status)}
        </span>
      </div>
    </div>

    <dl class="idet-list">${rows}</dl>

    <div class="dlg-actions">
      <button type="button" class="btn btn-outline" data-dlg-close>Tutup</button>
      ${
        canBorrow
          ? `<a class="btn btn-primary" data-dlg-focus
               href="borrowing.html?code=${encodeURIComponent(item.instrument_code)}">
               Pinjam instrumen
             </a>`
          : `<span class="btn btn-primary" aria-disabled="true">Pinjam instrumen</span>`
      }
    </div>
  `, { wide: true });
}


/* ---------- Halaman Beranda ---------- */

async function initHome() {
  const heroStatus = document.getElementById("hero-status");

  if (!heroStatus) return;

  try {
    const items = await getInstruments();

    const count = status =>
      items.filter(item => item.status === status).length;

    heroStatus.innerHTML = ["available", "borrowed", "maintenance", "deployed"]
      .map(status => `
        <li>
          <span>${esc(STATUS_LABEL[status])}</span>
          <strong>${count(status)}</strong>
        </li>
      `).join("");

  } catch (error) {
    console.error("Gagal memuat data beranda:", error);

    heroStatus.innerHTML = `
      <li class="status-empty">
        Data belum dapat dimuat. Silakan coba lagi.
      </li>
    `;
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


const CATALOG_PER_PAGE = 20;
let catalogPage = 1;

function pagerHTML(current, pages) {
  if (pages <= 1) return "";

  const nums = Array.from({ length: pages }, (_, i) => i + 1).map(n => `
    <button type="button" class="pager-btn${n === current ? " is-current" : ""}"
      data-page="${n}" aria-label="Halaman ${n}"
      ${n === current ? 'aria-current="page"' : ""}>${n}</button>
  `).join("");

  return `
    <button type="button" class="pager-btn" data-page="${current - 1}"
      aria-label="Halaman sebelumnya" ${current === 1 ? "disabled" : ""}>&lsaquo;</button>
    ${nums}
    <button type="button" class="pager-btn" data-page="${current + 1}"
      aria-label="Halaman berikutnya" ${current === pages ? "disabled" : ""}>&rsaquo;</button>
  `;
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
    const searchable = [
      item.generic_name,
      item.instrument_name,
      item.instrument_code,
      item.inventory_no,
      item.brand,
      item.model,
      item.category_name
    ].join(" ").toLowerCase();

    return (
      (!keyword || searchable.includes(keyword)) &&
      (activeCategory === "all" ||
        item.category_name === activeCategory) &&
      (status === "all" || item.status === status)
    );
  });

  const pages = Math.max(1, Math.ceil(shown.length / CATALOG_PER_PAGE));

  catalogPage = Math.min(Math.max(1, catalogPage), pages);

  const start = (catalogPage - 1) * CATALOG_PER_PAGE;
  const pageItems = shown.slice(start, start + CATALOG_PER_PAGE);

  countEl.textContent = pages > 1
    ? `Menampilkan ${start + 1}–${start + pageItems.length} dari ${shown.length} instrumen`
    : `${shown.length} dari ${catalogItems.length} instrumen`;

  ["pager-top", "pager-bottom"].forEach(id => {
    const el = document.getElementById(id);

    if (el) el.innerHTML = pagerHTML(catalogPage, pages);
  });

  grid.innerHTML = shown.length
    ? pageItems.map(cardHTML).join("")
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

    searchEl.addEventListener("input", () => { catalogPage = 1; renderCatalog(); });
    statusEl.addEventListener("change", () => { catalogPage = 1; renderCatalog(); });

    document.querySelectorAll(".pager").forEach(pager => {
      pager.addEventListener("click", event => {
        const button = event.target.closest("[data-page]");

        if (!button || button.disabled) return;

        catalogPage = Number(button.dataset.page);
        renderCatalog();

        document.querySelector(".result-bar").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    chipsEl.addEventListener("click", event => {
      const button = event.target.closest(".chip");

      if (!button) return;

      activeCategory = button.dataset.cat;
      catalogPage = 1;

      renderCategoryChips();
      renderCatalog();
    });

    resetEl.addEventListener("click", () => {
      searchEl.value = "";
      statusEl.value = "all";
      activeCategory = "all";
      catalogPage = 1;

      renderCategoryChips();
      renderCatalog();
    });

    grid.addEventListener("click", event => {
      const button = event.target.closest("[data-detail]");

      if (button) openDetail(button.dataset.detail);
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


/* ---------- Menjalankan halaman ---------- */

initHome();
initCatalog();
