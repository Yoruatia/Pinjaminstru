/* ==========================================================
   FORMULIR PEMINJAMAN DAN PENGEMBALIAN
   Dimuat setelah mock-data.js, api.js, dan main.js.
   ========================================================== */

function todayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;

  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

// Batas maksimal pengembalian: 1 tahun setelah tanggal peminjaman.
function addOneYear(iso) {
  const [y, mo, d] = iso.split("-").map(Number);
  const date = new Date(y + 1, mo - 1, d);

  // 29 Feb tahun kabisat -> 28 Feb tahun berikutnya
  if (date.getMonth() !== mo - 1) date.setDate(0);

  const pad = n => String(n).padStart(2, "0");

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatDateID(iso) {
  const [y, mo, d] = iso.split("-");

  return `${d}/${mo}/${y}`;
}

function valueOf(id) {
  return document.getElementById(id).value.trim();
}


/* ---------- Validasi dan pesan kesalahan ---------- */

function fieldOf(control) {
  return control.closest(".form-field");
}

function errorBox(control) {
  const field = fieldOf(control);
  let box = field.querySelector(".field-error");

  if (!box) {
    box = document.createElement("p");
    box.className = "field-error";
    box.setAttribute("role", "alert");
    box.hidden = true;
    field.appendChild(box);
  }

  return box;
}

function setFieldError(control, message) {
  const box = errorBox(control);
  const target = control.classList.contains("dd-native")
    ? control.nextElementSibling.querySelector(".dd-btn")
    : control;

  box.textContent = message || "";
  box.hidden = !message;
  box.dataset.kind = "";
  target.classList.toggle("is-invalid", Boolean(message));

  if (message) {
    control.setAttribute("aria-invalid", "true");
  } else {
    control.removeAttribute("aria-invalid");
  }
}

function focusField(control) {
  if (control.classList.contains("dd-native")) {
    control.nextElementSibling.querySelector(".dd-btn").focus();
  } else {
    control.focus();
  }
}

// Kolom angka saja: karakter selain angka dibuang dan muncul peringatan kecil.
function digitsOnly(input) {
  input.setAttribute("inputmode", "numeric");
  input.setAttribute("autocomplete", "off");

  input.addEventListener("input", () => {
    const cleaned = input.value.replace(/\D+/g, "");

    if (cleaned !== input.value) {
      input.value = cleaned;
      setFieldError(input, "Hanya masukkan angka");
      errorBox(input).dataset.kind = "digits";
      clearTimeout(input._digitTimer);
      input._digitTimer = setTimeout(() => {
        if (errorBox(input).dataset.kind === "digits") setFieldError(input, "");
      }, 3000);
    } else if (errorBox(input).dataset.kind !== "digits" && input.value) {
      setFieldError(input, "");
    }
  });
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Mengembalikan pesan kesalahan untuk satu kolom, atau "" jika sudah benar.
function checkRule(rule) {
  const control = document.getElementById(rule.id);
  const value = control.value.trim();

  if (!value) return rule.optional ? "" : rule.empty;

  if (rule.type === "digits" && /\D/.test(value)) return "Hanya masukkan angka";

  if (rule.type === "email" && !EMAIL_PATTERN.test(value)) {
    return "Format email tidak valid, contoh: nama@email.com";
  }

  if (rule.type === "phone" && (value.length < 8 || value.length > 15)) {
    return "Nomor telepon harus 8 sampai 15 angka";
  }

  return rule.extra ? rule.extra(value) : "";
}

function bindRules(rules) {
  rules.forEach(rule => {
    const control = document.getElementById(rule.id);

    if (rule.type === "digits" || rule.type === "phone") digitsOnly(control);

    const eventName = control.tagName === "SELECT" || control.type === "date"
      ? "change"
      : "blur";

    control.addEventListener(eventName, () => {
      if (rule.dependsOn) return;
      setFieldError(control, checkRule(rule));
    });

    if (eventName === "blur") {
      control.addEventListener("input", () => {
        if (control.getAttribute("aria-invalid") && control.value.trim() &&
            errorBox(control).dataset.kind !== "digits") {
          setFieldError(control, checkRule(rule));
        }
      });
    }
  });
}

function validateRules(rules) {
  let firstBad = null;

  rules.forEach(rule => {
    const control = document.getElementById(rule.id);
    const message = checkRule(rule);

    setFieldError(control, message);

    if (message && !firstBad) firstBad = control;
  });

  if (firstBad) focusField(firstBad);

  return !firstBad;
}

const BORROW_RULES = [
  { id: "borrower-name", empty: "Nama lengkap wajib diisi" },
  { id: "borrower-id", type: "digits", empty: "NIM / NIP wajib diisi" },
  { id: "borrower-email", type: "email", empty: "Email wajib diisi" },
  { id: "borrower-phone", type: "phone", empty: "Nomor telepon wajib diisi" },
  { id: "borrower-affiliation", empty: "Program studi / instansi wajib diisi" },
  { id: "instrument-type", empty: "Pilih jenis instrumen" },
  { id: "instrument-unit", empty: "Pilih unit yang akan dipinjam" },
  {
    id: "borrow-date",
    empty: "Tanggal peminjaman wajib diisi",
    extra: value => value < todayISO() ? "Tanggal peminjaman tidak boleh sebelum hari ini" : ""
  },
  {
    id: "return-date",
    empty: "Rencana pengembalian wajib diisi",
    extra: value => {
      const start = document.getElementById("borrow-date").value;

      if (!start) return "";
      if (value < start) return "Tanggal pengembalian tidak boleh sebelum tanggal peminjaman";

      const limit = addOneYear(start);

      return value > limit
        ? `Pengembalian maksimal 1 tahun setelah peminjaman (paling lambat ${formatDateID(limit)})`
        : "";
    }
  },
  { id: "purpose", empty: "Tujuan penggunaan wajib diisi" }
];

const RETURN_RULES = [
  { id: "returner-name", empty: "Nama lengkap wajib diisi" },
  { id: "returner-id", type: "digits", empty: "NIM / NIP wajib diisi" },
  { id: "returner-email", type: "email", empty: "Email wajib diisi" },
  { id: "returner-phone", type: "phone", optional: true },
  { id: "instrument-type", empty: "Pilih jenis instrumen yang dikembalikan" },
  { id: "instrument-unit", empty: "Pilih unit yang dikembalikan" },
  {
    id: "actual-return-date",
    empty: "Tanggal pengembalian wajib diisi",
    extra: value => value > todayISO() ? "Tanggal pengembalian tidak boleh melewati hari ini" : ""
  },
  { id: "condition", empty: "Pilih kondisi instrumen" }
];

function clearFormErrors(form) {
  form.querySelectorAll(".field-error").forEach(box => { box.hidden = true; box.textContent = ""; });
  form.querySelectorAll(".is-invalid").forEach(el => el.classList.remove("is-invalid"));
  form.querySelectorAll("[aria-invalid]").forEach(el => el.removeAttribute("aria-invalid"));
}

/* ---------- Pilihan instrumen: jenis (generik) lalu unit ---------- */

function previewHTML(item) {
  const meta = [brandModel(item), item.category_name]
    .filter(Boolean)
    .join(" · ");

  const place = [item.location_name, item.position]
    .filter(Boolean)
    .join(", ");

  return `
    <div class="pick-thumb">${thumbHTML(item)}</div>

    <div class="pick-info">
      <span class="instrument-code">${esc(item.instrument_code)}</span>
      <strong>${esc(item.generic_name)}</strong>
      <span class="pick-specific">${esc(item.instrument_name)}</span>
      <span class="pick-meta">${esc(meta)}</span>
      ${place ? `<span class="pick-meta">Lokasi: ${esc(place)}</span>` : ""}
      <span class="badge badge--${esc(item.status)}">
        ${esc(STATUS_LABEL[item.status] || item.status)}
      </span>
    </div>
  `;
}

async function setupInstrumentPicker({ statusNeeded, emptyText, hintId }) {
  const typeSelect = document.getElementById("instrument-type");
  const unitSelect = document.getElementById("instrument-unit");
  const preview = document.getElementById("instrument-preview");
  const hint = document.getElementById(hintId);

  const all = await getInstruments();
  const eligible = all.filter(item => item.status === statusNeeded);
  const groups = groupByGeneric(eligible);

  function showHint(text) {
    if (!hint) return;

    hint.textContent = text || "";
    hint.hidden = !text;
  }

  function fillUnits(genericName) {
    const group = groups.find(entry => entry.generic_name === genericName);

    unitSelect.innerHTML =
      '<option value="" disabled selected>Pilih unit</option>' +
      (group ? group.units.map(item => `
        <option value="${esc(item.instrument_code)}">
          ${esc(item.instrument_code)} · ${esc(item.instrument_name)}
        </option>
      `).join("") : "");

    unitSelect.disabled = !group;
    preview.hidden = true;
    preview.innerHTML = "";
  }

  function showPreview(code) {
    const item = all.find(entry => entry.instrument_code === code);

    if (!item) return;

    preview.innerHTML = previewHTML(item);
    preview.hidden = false;
  }

  if (!groups.length) {
    typeSelect.innerHTML = `<option value="" disabled selected>${esc(emptyText)}</option>`;
    typeSelect.disabled = true;
    unitSelect.disabled = true;
    return { all, reset() {}, selected: () => null };
  }

  // Pilihan jenis dikelompokkan per kategori.
  const byCategory = new Map();

  groups.forEach(group => {
    if (!byCategory.has(group.category_name)) {
      byCategory.set(group.category_name, []);
    }

    byCategory.get(group.category_name).push(group);
  });

  typeSelect.innerHTML =
    '<option value="" disabled selected>Pilih jenis instrumen</option>' +
    [...byCategory.entries()].map(([category, entries]) => `
      <optgroup label="${esc(category)}">
        ${entries.map(group => `
          <option value="${esc(group.generic_name)}">
            ${esc(group.generic_name)} (${group.units.length} unit)
          </option>
        `).join("")}
      </optgroup>
    `).join("");

  typeSelect.addEventListener("change", () => {
    showHint("");
    fillUnits(typeSelect.value);

    const group = groups.find(entry => entry.generic_name === typeSelect.value);

    if (group && group.units.length === 1) {
      unitSelect.value = group.units[0].instrument_code;
      showPreview(unitSelect.value);
    }
  });

  unitSelect.addEventListener("change", () => showPreview(unitSelect.value));

  fillUnits("");

  // Pilihan awal dari tautan katalog: ?code=MET-XXX-000
  const code = new URLSearchParams(window.location.search).get("code");

  if (code) {
    const wanted = all.find(item => item.instrument_code === code);
    const ok = wanted && wanted.status === statusNeeded;

    if (ok) {
      typeSelect.value = wanted.generic_name;
      fillUnits(wanted.generic_name);
      unitSelect.value = wanted.instrument_code;
      showPreview(wanted.instrument_code);
    } else if (wanted) {
      showHint(
        `${wanted.instrument_code} (${wanted.generic_name}) berstatus ` +
        `${(STATUS_LABEL[wanted.status] || wanted.status).toLowerCase()}, ` +
        `jadi tidak bisa dipilih di formulir ini.`
      );
    }
  }

  return {
    all,
    selected: () => all.find(item => item.instrument_code === unitSelect.value) || null,
    reset() {
      typeSelect.value = "";
      fillUnits("");
      showHint("");
    }
  };
}


/* ---------- Pesan kesalahan dari database ---------- */

const UNIT_GONE_CODES = ["unit_not_available", "unit_has_pending_request", "unit_not_found"];

function showSaveError(title, error) {
  const offline = error.code === "network";

  showNotice({
    tone: "error",
    title: offline ? "Tidak bisa terhubung ke server" : title,
    message: offline
      ? "Periksa koneksi internetmu lalu coba lagi."
      : "Terjadi kendala saat menyimpan formulir. Silakan coba lagi nanti."
  });
}

function handleBorrowError(error, unit) {
  if (UNIT_GONE_CODES.includes(error.code)) {
    showNotice({
      tone: "error",
      title: "Unit tidak tersedia",
      message: error.code === "unit_has_pending_request"
        ? `${unit.instrument_code} sedang diajukan orang lain dan menunggu persetujuan. Silakan pilih unit lain.`
        : `${unit.instrument_code} sudah tidak tersedia. Silakan pilih unit lain.`,
      onClose: () => window.location.reload()
    });
    return;
  }

  const fieldErrors = {
    borrow_date_in_past: ["borrow-date", "Tanggal peminjaman tidak boleh sebelum hari ini"],
    return_before_borrow: ["return-date", "Tanggal pengembalian tidak boleh sebelum tanggal peminjaman"],
    return_too_late: ["return-date", "Pengembalian maksimal 1 tahun setelah peminjaman"]
  };

  if (fieldErrors[error.code]) {
    const [id, message] = fieldErrors[error.code];
    const control = document.getElementById(id);

    setFieldError(control, message);
    focusField(control);
    return;
  }

  showSaveError("Pengajuan belum tersimpan", error);
}

function handleReturnError(error) {
  const unitInput = document.getElementById("instrument-unit");
  const idInput = document.getElementById("returner-id");
  const dateInput = document.getElementById("actual-return-date");

  const map = {
    borrower_mismatch: [idInput, "NIM / NIP tidak sesuai dengan data peminjaman unit ini"],
    request_not_found: [unitInput, "Data peminjaman yang disetujui untuk unit ini tidak ditemukan"],
    unit_not_borrowed: [unitInput, "Unit ini tidak sedang dipinjam"],
    unit_not_found: [unitInput, "Unit tidak ditemukan"],
    return_already_submitted: [unitInput, "Pengembalian unit ini sudah diajukan dan menunggu verifikasi pengelola"],
    return_date_in_future: [dateInput, "Tanggal pengembalian tidak boleh melewati hari ini"],
    return_before_borrow: [dateInput, "Tanggal pengembalian tidak boleh sebelum tanggal peminjaman"]
  };

  if (map[error.code]) {
    const [control, message] = map[error.code];

    setFieldError(control, message);
    focusField(control);
    return;
  }

  showSaveError("Pengembalian belum tersimpan", error);
}

/* ---------- Formulir peminjaman ---------- */

async function initBorrowingForm() {
  const form = document.getElementById("borrowing-form");

  if (!form) return;

  const picker = await setupInstrumentPicker({
    statusNeeded: "available",
    emptyText: "Belum ada instrumen tersedia",
    hintId: "pick-hint"
  });

  const borrowDate = document.getElementById("borrow-date");
  const returnDate = document.getElementById("return-date");

  form.noValidate = true;
  bindRules(BORROW_RULES);

  borrowDate.min = todayISO();
  returnDate.min = todayISO();

  borrowDate.addEventListener("change", () => {
    returnDate.min = borrowDate.value || todayISO();

    if (returnDate.value && returnDate.value < borrowDate.value) {
      returnDate.value = borrowDate.value;
    }

    returnDate.max = borrowDate.value ? addOneYear(borrowDate.value) : "";

    if (returnDate.getAttribute("aria-invalid") || returnDate.value) {
      setFieldError(returnDate, checkRule(BORROW_RULES.find(r => r.id === "return-date")));
    }
  });

  form.addEventListener("reset", () => {
    // Menunggu reset bawaan form selesai sebelum mengosongkan pilihan.
    clearFormErrors(form);
    borrowDate.min = todayISO();
    returnDate.min = todayISO();
    returnDate.max = "";
    setTimeout(() => picker.reset(), 0);
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!validateRules(BORROW_RULES)) return;

    const unit = picker.selected();

    const submitButton = form.querySelector("button[type=submit]");

    submitButton.disabled = true;

    try {
      await submitBorrowRequest({
        borrower_name: valueOf("borrower-name"),
        borrower_id: valueOf("borrower-id"),
        borrower_email: valueOf("borrower-email"),
        borrower_phone: valueOf("borrower-phone"),
        borrower_affiliation: valueOf("borrower-affiliation"),
        instrument_id: unit.instrument_id,
        instrument_code: unit.instrument_code,
        instrument_name: unit.instrument_name,
        generic_name: unit.generic_name,
        borrow_date: borrowDate.value,
        return_date: returnDate.value,
        purpose: valueOf("purpose")
      });

      form.reset();

      showNotice({
        title: "Formulir peminjaman berhasil diisi",
        message: "Peminjamanmu telah diterima dan menunggu persetujuan pengelola. Hasilnya akan dikirim ke emailmu."
      });

    } catch (error) {
      handleBorrowError(toApiError(error), unit);

    } finally {
      submitButton.disabled = false;
    }
  });
}


/* ---------- Formulir pengembalian ---------- */

async function initReturningForm() {
  const form = document.getElementById("return-form");

  if (!form) return;

  const picker = await setupInstrumentPicker({
    statusNeeded: "borrowed",
    emptyText: "Tidak ada instrumen yang sedang dipinjam",
    hintId: "pick-hint"
  });

  const dateInput = document.getElementById("actual-return-date");

  // Kolom tanggal dibiarkan kosong saat dibuka dan setelah reset,
  // sama seperti formulir peminjaman.
  form.noValidate = true;
  bindRules(RETURN_RULES);
  dateInput.max = todayISO();

  form.addEventListener("reset", () => {
    clearFormErrors(form);
    setTimeout(() => picker.reset(), 0);
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!validateRules(RETURN_RULES)) return;

    const unit = picker.selected();
    const submitButton = form.querySelector("button[type=submit]");

    submitButton.disabled = true;

    try {
      await submitReturnRequest({
        borrower_name: valueOf("returner-name"),
        borrower_id: valueOf("returner-id"),
        borrower_email: valueOf("returner-email"),
        borrower_phone: valueOf("returner-phone"),
        instrument_id: unit.instrument_id,
        instrument_code: unit.instrument_code,
        instrument_name: unit.instrument_name,
        generic_name: unit.generic_name,
        actual_return_date: dateInput.value,
        condition: document.getElementById("condition").value,
        notes: valueOf("return-notes")
      });

      form.reset();

      showNotice({
        title: "Formulir pengembalian berhasil diisi",
        message: "Pengembalianmu telah diterima dan menunggu konfirmasi pengelola. Konfirmasinya akan dikirim ke emailmu."
      });

    } catch (error) {
      handleReturnError(toApiError(error));

    } finally {
      submitButton.disabled = false;
    }
  });
}


/* ---------- Menjalankan halaman ---------- */

initBorrowingForm();
initReturningForm();
