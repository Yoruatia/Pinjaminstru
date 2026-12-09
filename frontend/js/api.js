const API_BASE = "http://localhost:3000/api";
const USE_MOCK = true;

const STORAGE_KEY = "pinjaminstru_instruments";

/* ---------- Pemetaan gambar instrumen ---------- */

const INSTRUMENT_IMAGES = {
  "MET-WND-001": "assets/images/anemometer.png",
  "MET-WND-002": "assets/images/anemometer.png",
  "MET-PRS-001": "assets/images/barometer.png",
  "MET-RNG-001": "assets/images/rain_gauge.png",
  "MET-RNG-002": "assets/images/rain_gauge.png",
  "MET-TMP-001": "assets/images/thermometer_digital.png",
  "MET-HYG-001": "assets/images/hygrometer.png",
  "MET-RAD-001": "assets/images/pyranometer.png",
  "MET-AWS-001": "assets/images/aws.png",
  "MET-TST-001": "assets/images/thermometer_test.png"
};

/* ---------- Data awal ---------- */

const MOCK_INSTRUMENTS = [
  {
    instrument_id: 1,
    instrument_code: "MET-WND-001",
    instrument_name: "Anemometer",
    category_name: "Wind Measurement",
    brand: "Young",
    model: "05103",
    condition: "good",
    status: "deployed",
    description: "Mengukur kecepatan dan arah angin."
  },
  {
    instrument_id: 2,
    instrument_code: "MET-WND-002",
    instrument_name: "Anemometer",
    category_name: "Wind Measurement",
    brand: "Young",
    model: "05103",
    condition: "good",
    status: "borrowed",
    description: "Mengukur kecepatan dan arah angin."
  },
  {
    instrument_id: 3,
    instrument_code: "MET-PRS-001",
    instrument_name: "Barometer Digital",
    category_name: "Atmospheric Pressure",
    brand: "Vaisala",
    model: "PTB330",
    condition: "good",
    status: "available",
    description: "Mengukur tekanan udara."
  },
  {
    instrument_id: 4,
    instrument_code: "MET-RNG-001",
    instrument_name: "Rain Gauge",
    category_name: "Precipitation Measurement",
    brand: "Davis",
    model: "7852",
    condition: "good",
    status: "available",
    description: "Mengukur curah hujan (tipping bucket)."
  },
  {
    instrument_id: 5,
    instrument_code: "MET-RNG-002",
    instrument_name: "Rain Gauge",
    category_name: "Precipitation Measurement",
    brand: "Davis",
    model: "7852",
    condition: "fair",
    status: "deployed",
    description: "Terpasang di stasiun ARG-001."
  },
  {
    instrument_id: 6,
    instrument_code: "MET-TMP-001",
    instrument_name: "Termometer Digital",
    category_name: "Temperature Measurement",
    brand: "Campbell",
    model: "HMP60",
    condition: "good",
    status: "available",
    description: "Mengukur suhu udara."
  },
  {
    instrument_id: 7,
    instrument_code: "MET-HYG-001",
    instrument_name: "Hygrometer",
    category_name: "Humidity Measurement",
    brand: "Vaisala",
    model: "HMP155",
    condition: "fair",
    status: "maintenance",
    description: "Sedang dikalibrasi ulang."
  },
  {
    instrument_id: 8,
    instrument_code: "MET-RAD-001",
    instrument_name: "Pyranometer",
    category_name: "Radiation Measurement",
    brand: "Kipp & Zonen",
    model: "CMP3",
    condition: "good",
    status: "borrowed",
    description: "Mengukur radiasi matahari."
  },
  {
    instrument_id: 9,
    instrument_code: "MET-AWS-001",
    instrument_name: "Automatic Weather Station",
    category_name: "Automatic Weather Station",
    brand: "Davis",
    model: "Vantage Pro2",
    condition: "good",
    status: "deployed",
    description: "Terpasang di AWS-001, Kampus."
  },
  {
    instrument_id: 10,
    instrument_code: "MET-TST-001",
    instrument_name: "Thermometer Test",
    category_name: "Temperature Measurement",
    brand: "Test Brand",
    model: "T-001",
    condition: "good",
    status: "maintenance",
    description: "Instrumen untuk pengujian."
  }
];

/* ---------- Label status ---------- */

const STATUS_LABEL = {
  available: "Tersedia",
  borrowed: "Dipinjam",
  maintenance: "Perawatan",
  deployed: "Terpasang di stasiun"
};

/* ---------- Helper data ---------- */

function cloneInstruments(items) {
  return JSON.parse(JSON.stringify(items));
}

/* ---------- Menambahkan gambar instrumen ---------- */

function addInstrumentImages(items) {
  return items.map(item => ({
    ...item,
    image_url:
      item.image_url ||
      INSTRUMENT_IMAGES[item.instrument_code] ||
      null
  }));
}

/* ---------- Mengambil data lokal ---------- */

function getLocalInstruments() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (saved === null) {
      return null;
    }

    const parsed = JSON.parse(saved);

    return Array.isArray(parsed) ? parsed : null;

  } catch (error) {
    console.error("Gagal membaca data lokal:", error);
    return null;
  }
}

/* ---------- Menyimpan data ---------- */

function saveInstruments(items) {
  try {
    if (!Array.isArray(items)) {
      throw new Error("Data instrumen harus berupa array.");
    }

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(items)
    );

    return true;

  } catch (error) {
    console.error("Gagal menyimpan data instrumen:", error);
    return false;
  }
}

/* ---------- Mengambil seluruh inventaris ---------- */

async function getInstruments() {
  const localData = getLocalInstruments();

  // Prioritaskan data yang tersimpan di browser.
  if (localData !== null) {
    return addInstrumentImages(localData);
  }

  // Gunakan data demo selama backend belum aktif.
  if (USE_MOCK) {
    return addInstrumentImages(
      cloneInstruments(MOCK_INSTRUMENTS)
    );
  }

  // Mengambil data dari backend.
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

/* ---------- Menghapus data lokal ---------- */

function resetLocalInstruments() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    return true;

  } catch (error) {
    console.error("Gagal menghapus data lokal:", error);
    return false;
  }
}

/* ---------- Sinkronisasi data antar-tab ---------- */

window.addEventListener("storage", event => {
  if (event.key === STORAGE_KEY) {
    console.log("Data inventaris diperbarui dari tab lain.");
  }
});