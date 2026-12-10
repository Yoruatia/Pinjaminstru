/* ==========================================================
   PETA AWS (dipakai beranda dan halaman Peta jaringan)
   Dimuat setelah leaflet.js, mock-data.js, api.js, dan main.js.
   ========================================================== */

const MAP_CENTER = [-6.8903, 107.6103];

const COMPASS = [
  "Utara", "Timur Laut", "Timur", "Tenggara",
  "Selatan", "Barat Daya", "Barat", "Barat Laut"
];

function compassName(degrees) {
  return COMPASS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}

function formatNumber(value, digits = 1) {
  return Number(value).toLocaleString("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

/* ---------- Marker, tooltip, dan popup ---------- */

function awsIcon() {
  return L.divIcon({
    className: "aws-pin-wrap",
    html: '<span class="aws-pin">AWS</span>',
    iconSize: [46, 34],
    iconAnchor: [23, 34],
    tooltipAnchor: [0, -34],
    popupAnchor: [0, -32]
  });
}

function observationIsDummy() {
  return typeof OBSERVATION_IS_DUMMY === "undefined" || OBSERVATION_IS_DUMMY;
}

function observationRows(obs) {
  return [
    ["Temperatur", `${formatNumber(obs.temperature)} °C`],
    ["Kecepatan angin", `${formatNumber(obs.wind_speed)} m/s`],
    ["Arah angin", `${Math.round(obs.wind_direction)}° (${compassName(obs.wind_direction)})`],
    ["Curah hujan", `${formatNumber(obs.rainfall)} mm`],
    ["Kelembapan", `${Math.round(obs.humidity)} %`]
  ];
}

function popupHTML(station) {
  const instrument = station.instrument;

  const rows = (station.observation ? observationRows(station.observation) : []).map(([label, value]) => `
    <div class="aws-obs-row">
      <dt>${esc(label)}</dt>
      <dd>${esc(value)}</dd>
    </div>
  `).join("");

  const sub = instrument
    ? `${instrument.instrument_name} · ${instrument.instrument_code}`
    : station.instrument_code;

  return `
    <div class="aws-popup">
      <p class="aws-popup-code">${esc(station.station_code)}</p>
      <h3 class="aws-popup-title">${esc(station.station_name)}</h3>
      <p class="aws-popup-sub">${esc(sub)}</p>

      ${station.observation
        ? `<dl class="aws-obs">${rows}</dl>
           <p class="aws-popup-time">
             Pengamatan ${esc(formatDateTimeID(station.observed_at))}
             ${observationIsDummy() ? "<br>Data contoh (dummy)" : ""}
           </p>`
        : '<p class="aws-popup-time">Belum ada data pengamatan untuk AWS ini.</p>'}
    </div>
  `;
}

function addStationMarker(map, station) {
  const marker = L.marker([station.lat, station.lng], {
    icon: awsIcon()
  }).addTo(map);

  // Hover: nama stasiun.
  marker.bindTooltip(esc(station.station_name), {
    direction: "top",
    className: "aws-tooltip"
  });

  // Klik: data hasil pengamatan.
  marker.bindPopup(popupHTML(station), {
    className: "aws-popup-wrap",
    minWidth: 230,
    maxWidth: 280
  });

  return marker;
}

function createMap(elementId, options = {}) {
  const element = document.getElementById(elementId);

  if (!element || typeof L === "undefined") {
    console.error("Leaflet atau elemen peta tidak ditemukan.");
    return null;
  }

  if (element._leaflet_id) return null;

  const map = L.map(elementId, options).setView(MAP_CENTER, 17);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);

  setTimeout(() => map.invalidateSize(), 200);

  return map;
}


/* ---------- Peta mini di beranda ---------- */

async function initHomeMap() {
  if (!document.getElementById("home-map")) return;
  const map = createMap("home-map", { scrollWheelZoom: false });

  if (!map) return;

  try {
    const stations = await getAwsStations();
    const markers = stations.map(station => addStationMarker(map, station));

    if (markers.length) {
      map.fitBounds(L.featureGroup(markers).getBounds(), {
        padding: [50, 50],
        maxZoom: 17
      });
    }

  } catch (error) {
    console.error("Gagal memuat AWS untuk peta beranda:", error);
  }
}


/* ---------- Halaman Peta jaringan ---------- */

const NET = {
  map: null,
  items: [],          // seluruh unit AWS
  stations: new Map(), // instrument_code -> stasiun
  markers: new Map()   // instrument_code -> marker
};

function awsLocationText(item) {
  const station = NET.stations.get(item.instrument_code);

  return station ? station.station_name : (item.location_name || "Belum ditentukan");
}

function renderSummary() {
  const count = status => NET.items.filter(item => item.status === status).length;

  const values = {
    totalCount: NET.items.length,
    deployedCount: count("deployed"),
    availableCount: count("available"),
    borrowedCount: count("borrowed"),
    maintenanceCount: count("maintenance")
  };

  Object.entries(values).forEach(([id, value]) => {
    const el = document.getElementById(id);

    if (el) el.textContent = value;
  });
}

function filteredAws() {
  const keyword = document.getElementById("searchInput").value.trim().toLowerCase();
  const status = document.getElementById("statusFilter").value;

  return NET.items.filter(item => {
    const station = NET.stations.get(item.instrument_code);

    const searchable = [
      item.instrument_code,
      item.generic_name,
      item.instrument_name,
      station ? station.station_code : "",
      awsLocationText(item)
    ].join(" ").toLowerCase();

    return (!keyword || searchable.includes(keyword)) &&
      (status === "all" || item.status === status);
  });
}

function renderAwsList(items) {
  const list = document.getElementById("awsList");

  if (!items.length) {
    list.innerHTML = '<div class="aws-empty">Tidak ada AWS yang sesuai dengan pencarian.</div>';
    return;
  }

  list.innerHTML = items.map(item => {
    const station = NET.stations.get(item.instrument_code);

    return `
      <button type="button" class="aws-item ${station ? "aws-item--onmap" : ""}"
        data-code="${esc(item.instrument_code)}">
        <span class="aws-item-top">
          <span class="aws-item-code">${esc(item.instrument_code)}</span>
          <span class="badge badge--${esc(item.status)}">
            ${esc(STATUS_LABEL[item.status] || item.status)}
          </span>
        </span>
        <span class="aws-item-name">${esc(item.generic_name)}</span>
        <span class="aws-item-loc">${esc(awsLocationText(item))}</span>
      </button>
    `;
  }).join("");
}

function renderAwsMarkers(items) {
  NET.markers.forEach(marker => NET.map.removeLayer(marker));
  NET.markers.clear();

  items.forEach(item => {
    const station = NET.stations.get(item.instrument_code);

    if (!station) return;

    NET.markers.set(item.instrument_code, addStationMarker(NET.map, station));
  });
}

function setMapNote(text) {
  const note = document.getElementById("mapNote");

  note.textContent = text;
  note.hidden = !text;
}

function focusAws(code) {
  const item = NET.items.find(entry => entry.instrument_code === code);

  if (!item) return;

  const marker = NET.markers.get(code);
  const station = NET.stations.get(code);

  if (marker && station) {
    setMapNote("");
    NET.map.setView([station.lat, station.lng], 18);
    marker.openPopup();
    return;
  }

  setMapNote(
    `${item.instrument_code} berstatus ${(STATUS_LABEL[item.status] || item.status).toLowerCase()} ` +
    `dan belum terpasang di lapangan, jadi tidak ada titiknya di peta.`
  );
}

function refreshNetwork() {
  const items = filteredAws();

  renderAwsList(items);
  renderAwsMarkers(items);
}

async function initNetworkMap() {
  const list = document.getElementById("awsList");

  if (!list) return;

  NET.map = createMap("map");

  if (!NET.map) return;

  try {
    const [instruments, stations] = await Promise.all([
      getInstruments(),
      getAwsStations()
    ]);

    NET.items = instruments.filter(item => item.generic_name === "AWS");

    stations.forEach(station => {
      NET.stations.set(station.instrument_code, station);
    });

    renderSummary();
    refreshNetwork();

  } catch (error) {
    console.error("Gagal memuat data AWS:", error);
    list.innerHTML = '<div class="aws-empty">Data AWS belum bisa dimuat.</div>';
  }

  document.getElementById("searchInput").addEventListener("input", refreshNetwork);
  document.getElementById("statusFilter").addEventListener("change", refreshNetwork);

  list.addEventListener("click", event => {
    const button = event.target.closest("[data-code]");

    if (button) focusAws(button.dataset.code);
  });
}


/* ---------- Menjalankan halaman ---------- */

initHomeMap();
initNetworkMap();
