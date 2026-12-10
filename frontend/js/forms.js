/* ==========================================================
   FORMULIR PEMINJAMAN DAN PENGEMBALIAN
   Dimuat setelah mock-data.js, api.js, dan main.js.
   ========================================================== */

function todayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;

  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function valueOf(id) {
  return document.getElementById(id).value.trim();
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

  borrowDate.min = todayISO();
  returnDate.min = todayISO();

  borrowDate.addEventListener("change", () => {
    returnDate.min = borrowDate.value || todayISO();

    if (returnDate.value && returnDate.value < borrowDate.value) {
      returnDate.value = borrowDate.value;
    }
  });

  form.addEventListener("reset", () => {
    // Menunggu reset bawaan form selesai sebelum mengosongkan pilihan.
    setTimeout(() => picker.reset(), 0);
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const unit = picker.selected();

    if (!unit) {
      showNotice({
        tone: "error",
        title: "Instrumen belum dipilih",
        message: "Pilih jenis instrumen dan unit yang akan dipinjam."
      });
      return;
    }

    try {
      // Pastikan unit masih tersedia saat formulir dikirim.
      const latest = (await getInstruments())
        .find(item => item.instrument_code === unit.instrument_code);

      if (!latest || latest.status !== "available") {
        showNotice({
          tone: "error",
          title: "Unit tidak tersedia",
          message: `${unit.instrument_code} sudah tidak tersedia. Silakan pilih unit lain.`,
          onClose: () => window.location.reload()
        });
        return;
      }

      addRequest({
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
        message: "Peminjamanmu telah diterima. Terima kasih telah menggunakan layanan PinjamInstru."
      });

    } catch (error) {
      console.error("Gagal menyimpan pengajuan:", error);

      showNotice({
        tone: "error",
        title: "Pengajuan belum tersimpan",
        message: "Terjadi kendala saat menyimpan formulir. Silakan coba lagi."
      });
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

  dateInput.value = todayISO();
  dateInput.max = todayISO();

  form.addEventListener("reset", () => {
    setTimeout(() => {
      picker.reset();
      dateInput.value = todayISO();
    }, 0);
  });

  form.addEventListener("submit", event => {
    event.preventDefault();

    const unit = picker.selected();

    const fail = message => showNotice({
      tone: "error",
      title: "Pengembalian belum bisa diajukan",
      message
    });

    if (!unit) {
      fail("Pilih jenis instrumen dan unit yang akan dikembalikan.");
      return;
    }

    const borrowerId = valueOf("returner-id").toLowerCase();

    const request = loadRequests()
      .filter(item =>
        item.status === "approved" &&
        item.instrument_code === unit.instrument_code
      )
      .pop();

    if (!request) {
      fail(`Data peminjaman yang disetujui untuk ${unit.instrument_code} tidak ditemukan.`);
      return;
    }

    if (String(request.borrower_id).toLowerCase() !== borrowerId) {
      fail("NIM / NIP tidak sesuai dengan data peminjaman unit ini.");
      return;
    }

    const alreadySent = loadReturns().some(item =>
      item.instrument_code === unit.instrument_code &&
      item.status === "pending"
    );

    if (alreadySent) {
      fail("Pengembalian unit ini sudah diajukan dan menunggu verifikasi pengelola.");
      return;
    }

    try {
      addReturn({
        request_id: request.request_id,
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
        message: "Pengembalianmu telah diterima dan menunggu verifikasi pengelola. Terima kasih telah menggunakan layanan PinjamInstru."
      });

    } catch (error) {
      console.error("Gagal menyimpan pengembalian:", error);

      showNotice({
        tone: "error",
        title: "Pengembalian belum tersimpan",
        message: "Terjadi kendala saat menyimpan formulir. Silakan coba lagi."
      });
    }
  });
}


/* ---------- Menjalankan halaman ---------- */

initBorrowingForm();
initReturningForm();
