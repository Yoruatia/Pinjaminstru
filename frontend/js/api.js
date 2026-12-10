/* ==========================================================
   LAPISAN DATA PINJAMINSTRU
   Semua halaman mengambil data lewat file ini. Saat backend siap,
   cukup ubah USE_MOCK menjadi false dan isi fungsi fetch di bawah.
   Data contoh ada di js/mock-data.js (harus dimuat sebelum file ini).
   ========================================================== */

const API_BASE = "http://localhost:3000/api";
const USE_MOCK = true;

/* Ubah nilai ini setiap data contoh berubah, supaya data lama
   yang tersimpan di browser (localStorage) dibuang otomatis. */
const DATA_VERSION = "2026-12-10-inventaris-v1";

const STORAGE_KEY = "pinjaminstru_instruments";
const REQUEST_STORAGE_KEY = "pinjaminstru_borrow_requests";
const RETURN_KEY = "pinjaminstru_return_requests";
const VERSION_KEY = "pinjaminstru_data_version";

/* Kontak pengelola, dipakai di semua halaman */
const MANAGER_EMAIL = "meteorologianalisis@gmail.com";

/* ---------- Label ---------- */

const STATUS_LABEL = {
  available: "Tersedia",
  borrowed: "Dipinjam",
  maintenance: "Perawatan",
  deployed: "Terpasang di lapangan"
};

const CONDITION_LABEL = {
  good: "Baik",
  fair: "Cukup",
  poor: "Kurang baik",
  damaged: "Rusak",
  unknown: "Belum dicek"
};

/* ---------- Penyimpanan lokal ---------- */

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function ensureDataVersion() {
  try {
    if (localStorage.getItem(VERSION_KEY) !== DATA_VERSION) {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(REQUEST_STORAGE_KEY);
      localStorage.removeItem(RETURN_KEY);
      localStorage.setItem(VERSION_KEY, DATA_VERSION);
    }
  } catch (error) {
    console.warn("localStorage tidak tersedia:", error);
  }
}

ensureDataVersion();

function readList(key) {
  try {
    const saved = localStorage.getItem(key);
    if (saved === null) return null;

    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : null;

  } catch (error) {
    console.error("Gagal membaca data lokal:", error);
    return null;
  }
}

function writeList(key, items) {
  if (!Array.isArray(items)) {
    throw new Error("Data harus berupa array.");
  }

  localStorage.setItem(key, JSON.stringify(items));
  return true;
}

/* ---------- Gambar instrumen ---------- */

function addInstrumentImages(items) {
  return items.map(item => ({
    ...item,
    image_url: item.image_url || null
  }));
}

/* ---------- Instrumen ---------- */

function saveInstruments(items) {
  try {
    return writeList(STORAGE_KEY, items);
  } catch (error) {
    console.error("Gagal menyimpan data instrumen:", error);
    return false;
  }
}

async function getInstruments() {
  const local = readList(STORAGE_KEY);

  // Data yang tersimpan di browser diprioritaskan.
  if (local !== null) {
    return addInstrumentImages(local);
  }

  if (USE_MOCK) {
    return addInstrumentImages(clone(MOCK_INSTRUMENTS));
  }

  const response = await fetch(`${API_BASE}/instruments`);

  if (!response.ok) {
    throw new Error("Gagal mengambil data instrumen.");
  }

  const data = await response.json();

  if (!Array.isArray(data)) {
    throw new Error("Format data instrumen tidak valid.");
  }

  return addInstrumentImages(data);
}

function resetLocalInstruments() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(REQUEST_STORAGE_KEY);
    localStorage.removeItem(RETURN_KEY);
    return true;
  } catch (error) {
    console.error("Gagal menghapus data lokal:", error);
    return false;
  }
}

/* ---------- Pengajuan peminjaman ---------- */

function loadRequests() {
  const local = readList(REQUEST_STORAGE_KEY);
  return local !== null ? local : clone(MOCK_REQUESTS);
}

function saveRequestList(items) {
  return writeList(REQUEST_STORAGE_KEY, items);
}

function nextNumber(items, field, prefix) {
  const max = items.reduce((highest, item) => {
    const n = parseInt(String(item[field] || "").replace(prefix, ""), 10);
    return Number.isNaN(n) ? highest : Math.max(highest, n);
  }, 0);

  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}

function addRequest(data) {
  const items = loadRequests();

  const record = {
    request_id: nextNumber(items, "request_id", "REQ-"),
    submitted_at: new Date().toISOString(),
    status: "pending",
    ...data
  };

  items.push(record);
  saveRequestList(items);

  return record;
}

/* ---------- Pengajuan pengembalian ---------- */

function loadReturns() {
  const local = readList(RETURN_KEY);
  return local !== null ? local : clone(MOCK_RETURNS);
}

function saveReturnList(items) {
  return writeList(RETURN_KEY, items);
}

function addReturn(data) {
  const items = loadReturns();

  const record = {
    return_id: nextNumber(items, "return_id", "RET-"),
    submitted_at: new Date().toISOString(),
    status: "pending",
    ...data
  };

  items.push(record);
  saveReturnList(items);

  return record;
}

/* ---------- Jenis instrumen (nama generik) ---------- */

/* Mengelompokkan unit per nama generik, berurutan sesuai kategori. */
function groupByGeneric(items) {
  const groups = new Map();

  items.forEach(item => {
    const key = item.generic_name || item.instrument_name;

    if (!groups.has(key)) {
      groups.set(key, {
        generic_name: key,
        category_name: item.category_name,
        units: []
      });
    }

    groups.get(key).units.push(item);
  });

  return [...groups.values()].sort((a, b) =>
    a.category_name.localeCompare(b.category_name) ||
    a.generic_name.localeCompare(b.generic_name)
  );
}

/* Merek dan model digabung, bagian yang kosong dilewati. */
function brandModel(item) {
  return [item.brand, item.model].filter(Boolean).join(" ");
}

/* ---------- AWS dan data pengamatan ---------- */

/* Data pengamatan masih dummy. Waktu pengamatan dibulatkan ke jam terakhir. */
function latestObservationTime() {
  const now = new Date();
  now.setMinutes(0, 0, 0);
  return now;
}

async function getAwsStations() {
  const instruments = await getInstruments();

  if (USE_MOCK) {
    const observedAt = latestObservationTime();

    return AWS_STATIONS.map(station => {
      const instrument = instruments.find(item =>
        item.instrument_code === station.instrument_code
      );

      return {
        ...clone(station),
        instrument,
        observed_at: observedAt.toISOString()
      };
    });
  }

  const response = await fetch(`${API_BASE}/stations`);

  if (!response.ok) {
    throw new Error("Gagal mengambil data AWS.");
  }

  return response.json();
}

/* ---------- Sinkronisasi antar-tab ---------- */

window.addEventListener("storage", event => {
  if (event.key === STORAGE_KEY) {
    console.log("Data inventaris diperbarui dari tab lain.");
  }
});
