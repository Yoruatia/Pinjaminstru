/* ==========================================================
   LAPISAN DATA PINJAMINSTRU
   Semua halaman mengambil data lewat file ini. Saat backend siap,
   cukup ubah USE_MOCK menjadi false dan isi fungsi fetch di bawah.
   Data contoh ada di js/mock-data.js (harus dimuat sebelum file ini).
   ========================================================== */

/* Mode data:
   - Supabase aktif jika js/config.js berisi URL dan anon key
     (dan library supabase-js berhasil dimuat).
   - Selain itu memakai data contoh dari js/mock-data.js. */
const USE_SUPABASE =
  typeof SUPABASE_URL !== "undefined" &&
  typeof SUPABASE_ANON_KEY !== "undefined" &&
  Boolean(SUPABASE_URL && SUPABASE_ANON_KEY) &&
  typeof window.supabase !== "undefined";

const USE_MOCK = !USE_SUPABASE;

const db = USE_SUPABASE
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

if (!USE_SUPABASE) {
  console.info("PinjamInstru memakai data contoh (js/config.js belum diisi).");
}

/* Kode kesalahan dari database, mis. "unit_not_available".
   Kesalahan lain (jaringan, aturan tabel) menjadi "network" / "unknown". */
class ApiError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function toApiError(error) {
  if (error instanceof ApiError) return error;

  const message = String((error && error.message) || "");

  if (/^[a-z_]+$/.test(message)) return new ApiError(message);
  if (/fetch|network|failed to/i.test(message)) return new ApiError("network");

  console.error("Kesalahan dari database:", error);
  return new ApiError("unknown");
}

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

function mapInstrument(row) {
  return {
    instrument_id: row.instrument_id,
    instrument_code: row.instrument_code,
    inventory_no: row.inventory_no,
    instrument_name: row.instrument_name,
    generic_name: row.generic_name || row.instrument_name,
    description: row.description,
    category_name: row.categories ? row.categories.category_name : "",
    brand: row.brand,
    model: row.model,
    acquisition_year: row.acquisition_year,
    location_name: row.locations ? row.locations.location_name : null,
    position: row.position,
    condition: row.condition,
    status: row.status,
    has_manual: row.has_manual,
    notes: row.notes,
    image_url: row.image_url
  };
}

async function getInstruments() {
  if (USE_SUPABASE) {
    const { data, error } = await db
      .from("instruments")
      .select("*, categories(category_name), locations(location_name)")
      .order("instrument_code");

    if (error) throw toApiError(error);

    return addInstrumentImages(data.map(mapInstrument));
  }

  const local = readList(STORAGE_KEY);

  // Data yang tersimpan di browser diprioritaskan.
  if (local !== null) {
    return addInstrumentImages(local);
  }

  return addInstrumentImages(clone(MOCK_INSTRUMENTS));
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

/* ---------- Mengirim formulir ---------- */

function todayLocalISO() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);
}

function plusOneYear(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const day = (m === 2 && d === 29) ? 28 : d; // 29 Feb -> 28 Feb tahun berikutnya
  const pad = n => String(n).padStart(2, "0");

  return `${y + 1}-${pad(m)}-${pad(day)}`;
}

/* Mengirim pengajuan peminjaman. Melempar ApiError jika ditolak. */
async function submitBorrowRequest(data) {
  if (USE_SUPABASE) {
    const { error } = await db.rpc("submit_borrow_request", {
      p_instrument_code: data.instrument_code,
      p_borrower_name: data.borrower_name,
      p_borrower_id: data.borrower_id,
      p_borrower_email: data.borrower_email,
      p_borrower_phone: data.borrower_phone,
      p_borrower_affiliation: data.borrower_affiliation,
      p_borrow_date: data.borrow_date,
      p_return_date: data.return_date,
      p_purpose: data.purpose
    });

    if (error) throw toApiError(error);
    return;
  }

  // Mode contoh: aturan yang sama dengan fungsi di database.
  const unit = (await getInstruments())
    .find(item => item.instrument_code === data.instrument_code);

  if (!unit) throw new ApiError("unit_not_found");
  if (unit.status !== "available") throw new ApiError("unit_not_available");

  if (loadRequests().some(r => r.instrument_code === unit.instrument_code && r.status === "pending")) {
    throw new ApiError("unit_has_pending_request");
  }

  if (data.borrow_date < todayLocalISO()) throw new ApiError("borrow_date_in_past");
  if (data.return_date < data.borrow_date) throw new ApiError("return_before_borrow");
  if (data.return_date > plusOneYear(data.borrow_date)) throw new ApiError("return_too_late");

  addRequest(data);
}

/* Mengirim pengajuan pengembalian. Melempar ApiError jika ditolak. */
async function submitReturnRequest(data) {
  if (USE_SUPABASE) {
    const { error } = await db.rpc("submit_return", {
      p_instrument_code: data.instrument_code,
      p_borrower_id: data.borrower_id,
      p_actual_return_date: data.actual_return_date,
      p_condition: data.condition,
      p_notes: data.notes || null
    });

    if (error) throw toApiError(error);
    return;
  }

  const unit = (await getInstruments())
    .find(item => item.instrument_code === data.instrument_code);

  if (!unit) throw new ApiError("unit_not_found");
  if (unit.status !== "borrowed") throw new ApiError("unit_not_borrowed");

  const request = loadRequests()
    .filter(r => r.status === "approved" && r.instrument_code === unit.instrument_code)
    .pop();

  if (!request) throw new ApiError("request_not_found");

  if (String(request.borrower_id).toLowerCase() !== String(data.borrower_id).toLowerCase()) {
    throw new ApiError("borrower_mismatch");
  }

  if (loadReturns().some(r => r.instrument_code === unit.instrument_code && r.status === "pending")) {
    throw new ApiError("return_already_submitted");
  }

  if (data.actual_return_date > todayLocalISO()) throw new ApiError("return_date_in_future");

  addReturn({ ...data, request_id: request.request_id });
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
  if (USE_SUPABASE) {
    const [instruments, stationsRes, obsRes] = await Promise.all([
      getInstruments(),
      db.from("stations").select("*").order("station_code"),
      db.from("station_latest_observation").select("*")
    ]);

    if (stationsRes.error) throw toApiError(stationsRes.error);
    if (obsRes.error) throw toApiError(obsRes.error);

    return stationsRes.data.map(row => {
      const instrument = instruments.find(item => item.instrument_id === row.instrument_id);
      const obs = obsRes.data.find(item => item.station_id === row.station_id);

      return {
        station_code: row.station_code,
        station_name: row.station_name,
        lat: Number(row.latitude),
        lng: Number(row.longitude),
        instrument,
        instrument_code: instrument ? instrument.instrument_code : null,
        observed_at: obs ? obs.observed_at : null,
        observation: obs ? {
          temperature: Number(obs.temperature_c),
          wind_speed: Number(obs.wind_speed_ms),
          wind_direction: Number(obs.wind_direction_deg),
          rainfall: Number(obs.rainfall_mm),
          humidity: Number(obs.humidity_pct)
        } : null
      };
    });
  }

  const instruments = await getInstruments();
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

/* ---------- Sinkronisasi antar-tab ---------- */

window.addEventListener("storage", event => {
  if (event.key === STORAGE_KEY) {
    console.log("Data inventaris diperbarui dari tab lain.");
  }
});
