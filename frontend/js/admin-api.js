/* ==========================================================
   LAPISAN DATA ADMIN PINJAMINSTRU
   Dimuat setelah api.js di halaman admin. Mengurus:
   - login admin (Supabase Auth) dan penjagaan halaman
   - membaca pengajuan peminjaman dan pengembalian
   - Setujui / Tolak lewat fungsi database (satu transaksi)
   - simpan inventaris
   - Realtime: pengajuan baru muncul tanpa refresh
   Tanpa kunci Supabase, semuanya berjalan di mode contoh
   (localStorage) seperti sebelumnya.
   ========================================================== */

const AdminAPI = (() => {
  const isMock = !USE_SUPABASE;

  const pad = n => String(n).padStart(3, "0");

  /* ---------- Pesan kesalahan ---------- */

  const MESSAGES = {
    not_admin: "Akun ini tidak punya akses admin.",
    request_not_found: "Pengajuan tidak ditemukan.",
    request_not_pending: "Pengajuan ini sudah diproses.",
    return_not_found: "Pengajuan pengembalian tidak ditemukan.",
    return_not_pending: "Pengajuan ini sudah diproses.",
    unit_not_available: "Instrumen sudah tidak tersedia, pengajuan tidak dapat disetujui.",
    unit_not_found: "Instrumen tidak ditemukan di inventaris.",
    unit_not_borrowed: "Status instrumen bukan Dipinjam. Periksa inventaris terlebih dahulu.",
    category_not_found: "Kategori tidak ditemukan.",
    duplicate_code: "Kode instrumen sudah digunakan.",
    session_expired: "Sesi login berakhir. Muat ulang halaman lalu masuk lagi.",
    network: "Tidak dapat terhubung ke server. Periksa koneksi internet.",
    unknown: "Terjadi kesalahan. Coba lagi."
  };

  function errorMessage(error) {
    const code = error instanceof ApiError ? error.code : toApiError(error).code;
    return MESSAGES[code] || MESSAGES.unknown;
  }

  /* Ubah kesalahan Supabase menjadi ApiError dengan kode yang dikenal. */
  function fail(error) {
    if (error instanceof ApiError) return error;

    const message = String((error && error.message) || "");

    if (error && error.code === "23505") return new ApiError("duplicate_code");
    if (error && error.code === "42501") return new ApiError("not_admin");
    if (/jwt|not authenticated|refresh token/i.test(message)) {
      return new ApiError("session_expired");
    }

    return toApiError(error);
  }

  /* ---------- Login ---------- */

  let currentAdmin = null;

  const LOGIN_CSS = `
    .aa-overlay{position:fixed;inset:0;z-index:200;background:#f5f8fc;
      display:flex;align-items:center;justify-content:center;padding:20px}
    .aa-box{width:100%;max-width:380px;background:#fff;border:1px solid #e6edf4;
      border-radius:14px;padding:30px 26px;box-shadow:0 10px 30px rgba(16,45,80,.08)}
    .aa-box h1{margin:0 0 4px;font-size:22px;color:#102d50}
    .aa-box p{margin:0 0 20px;font-size:13px;color:#5d7088}
    .aa-box label{display:block;font-size:12px;font-weight:800;color:#24364b;margin:14px 0 6px}
    .aa-box input{width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid #d5dfeb;
      border-radius:8px;font:inherit;font-size:14px}
    .aa-box input:focus{outline:2px solid #bcd6f0;border-color:#2463a5}
    .aa-box button{width:100%;margin-top:20px;padding:12px;border:0;border-radius:8px;
      background:#102d50;color:#fff;font:inherit;font-size:14px;font-weight:800;cursor:pointer}
    .aa-box button:hover{background:#2463a5}
    .aa-box button:disabled{opacity:.6;cursor:wait}
    .aa-err{display:none;margin-top:14px;padding:10px 12px;border-radius:8px;
      background:#ffebeb;color:#c43c3c;font-size:13px}
    .aa-err.show{display:block}
    .aa-back{display:block;text-align:center;margin-top:16px;font-size:12px;color:#2463a5}
    .aa-logout{margin-left:10px;border:0;border-radius:20px;padding:7px 13px;
      background:#102d50;color:#fff;font:inherit;font-size:12px;font-weight:800;cursor:pointer}
    .aa-logout:hover{background:#2463a5}
    .aa-right{display:flex;align-items:center}
  `;

  function showLogin(initialError) {
    return new Promise(resolve => {
      const style = document.createElement("style");
      style.textContent = LOGIN_CSS;
      document.head.appendChild(style);

      const overlay = document.createElement("div");
      overlay.className = "aa-overlay";
      overlay.innerHTML = `
        <form class="aa-box" novalidate>
          <h1>PinjamInstru</h1>
          <p>Masuk sebagai admin untuk mengelola peminjaman.</p>
          <label for="aa-email">Email</label>
          <input id="aa-email" type="email" autocomplete="username" required>
          <label for="aa-pass">Password</label>
          <input id="aa-pass" type="password" autocomplete="current-password" required>
          <div class="aa-err" role="alert"></div>
          <button type="submit">Masuk</button>
          <a class="aa-back" href="../index.html">Kembali ke beranda</a>
        </form>`;
      document.body.appendChild(overlay);

      const form = overlay.querySelector("form");
      const err = overlay.querySelector(".aa-err");
      const btn = overlay.querySelector("button");

      const showErr = text => {
        err.textContent = text;
        err.classList.add("show");
      };

      if (initialError) showErr(initialError);

      form.addEventListener("submit", async event => {
        event.preventDefault();
        err.classList.remove("show");

        const email = form.querySelector("#aa-email").value.trim();
        const password = form.querySelector("#aa-pass").value;

        if (!email || !password) {
          showErr("Isi email dan password.");
          return;
        }

        btn.disabled = true;
        btn.textContent = "Memeriksa...";

        try {
          const { error } = await db.auth.signInWithPassword({ email, password });

          if (error) {
            showErr(/invalid login/i.test(error.message)
              ? "Email atau password salah."
              : errorMessage(fail(error)));
            return;
          }

          const admin = await loadAdmin();

          if (!admin) {
            await db.auth.signOut();
            showErr(MESSAGES.not_admin);
            return;
          }

          overlay.remove();
          style.remove();
          resolve(admin);

        } catch (error) {
          showErr(errorMessage(error));
        } finally {
          btn.disabled = false;
          btn.textContent = "Masuk";
        }
      });

      form.querySelector("#aa-email").focus();
    });
  }

  /* Baris admin milik akun yang sedang login (null jika bukan admin). */
  async function loadAdmin() {
    const { data: userData } = await db.auth.getUser();
    const user = userData && userData.user;

    if (!user) return null;

    const { data, error } = await db
      .from("admins")
      .select("admin_id, username, full_name")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) throw fail(error);

    return data || null;
  }

  function decorateTopbar(admin) {
    const label = document.querySelector(".admin-label");
    if (!label) return;

    label.textContent = admin.full_name || admin.username || "Administrator";

    if (isMock || document.querySelector(".aa-logout")) return;

    if (!document.getElementById("aa-style")) {
      const style = document.createElement("style");
      style.id = "aa-style";
      style.textContent = LOGIN_CSS;
      document.head.appendChild(style);
    }

    const wrap = document.createElement("div");
    wrap.className = "aa-right";
    label.replaceWith(wrap);
    wrap.appendChild(label);

    const out = document.createElement("button");
    out.type = "button";
    out.className = "aa-logout";
    out.textContent = "Keluar";
    out.addEventListener("click", logout);
    wrap.appendChild(out);
  }

  async function logout() {
    try {
      await db.auth.signOut();
    } finally {
      location.reload();
    }
  }

  /* Jalankan onReady(admin) setelah admin terverifikasi.
     Di mode contoh langsung jalan tanpa login. */
  async function start(onReady) {
    if (isMock) {
      currentAdmin = { admin_id: 0, username: "demo", full_name: "Administrator (mode contoh)" };
      decorateTopbar(currentAdmin);
      onReady(currentAdmin);
      return;
    }

    let admin = null;
    let problem = "";

    try {
      const { data } = await db.auth.getSession();

      if (data && data.session) {
        admin = await loadAdmin();

        if (!admin) {
          await db.auth.signOut();
          problem = MESSAGES.not_admin;
        }
      }
    } catch (error) {
      problem = errorMessage(error);
    }

    if (!admin) admin = await showLogin(problem);

    currentAdmin = admin;
    decorateTopbar(admin);

    db.auth.onAuthStateChange(event => {
      if (event === "SIGNED_OUT") location.reload();
    });

    onReady(admin);
  }

  /* ---------- Pengajuan peminjaman ---------- */

  const REQUEST_SELECT =
    "*, instruments(instrument_id, instrument_code, instrument_name, generic_name)";

  function mapRequest(row) {
    const unit = row.instruments || {};

    return {
      _id: row.request_id,
      request_id: "REQ-" + pad(row.request_id),
      submitted_at: row.created_at,
      status: row.status,
      instrument_id: row.instrument_id,
      instrument_code: unit.instrument_code,
      instrument_name: unit.instrument_name,
      generic_name: unit.generic_name || unit.instrument_name,
      borrower_name: row.borrower_name,
      borrower_id: row.borrower_id,
      borrower_email: row.borrower_email,
      borrower_phone: row.borrower_phone,
      borrower_affiliation: row.borrower_affiliation,
      borrow_date: row.borrow_date,
      return_date: row.planned_return_date,
      purpose: row.purpose,
      approved_at: row.approved_at,
      rejected_at: row.rejected_at
    };
  }

  async function getRequests() {
    if (isMock) {
      return loadRequests().map(item => ({ ...item, _id: item.request_id }));
    }

    const { data, error } = await db
      .from("borrow_requests")
      .select(REQUEST_SELECT)
      .order("created_at", { ascending: false });

    if (error) throw fail(error);

    return data.map(mapRequest);
  }

  async function approveRequest(item) {
    if (!isMock) {
      const { error } = await db.rpc("approve_borrow_request", { p_request_id: item._id });
      if (error) throw fail(error);
      return;
    }

    const requests = loadRequests();
    const request = requests.find(r => r.request_id === item.request_id);

    if (!request || request.status !== "pending") throw new ApiError("request_not_pending");

    const instruments = await getInstruments();
    const unit = instruments.find(i => String(i.instrument_id) === String(request.instrument_id));

    if (!unit) throw new ApiError("unit_not_found");
    if (unit.status !== "available") throw new ApiError("unit_not_available");

    unit.status = "borrowed";
    saveInstruments(instruments);

    request.status = "approved";
    request.approved_at = new Date().toISOString();
    saveRequestList(requests);
  }

  async function rejectRequest(item) {
    if (!isMock) {
      const { error } = await db.rpc("reject_borrow_request", { p_request_id: item._id });
      if (error) throw fail(error);
      return;
    }

    const requests = loadRequests();
    const request = requests.find(r => r.request_id === item.request_id);

    if (!request || request.status !== "pending") throw new ApiError("request_not_pending");

    request.status = "rejected";
    request.rejected_at = new Date().toISOString();
    saveRequestList(requests);
  }

  /* ---------- Pengajuan pengembalian ---------- */

  function mapReturn(row) {
    const req = row.borrow_requests || {};
    const unit = req.instruments || {};

    return {
      _id: row.return_id,
      return_id: "RET-" + pad(row.return_id),
      request_id: "REQ-" + pad(row.request_id),
      submitted_at: row.created_at,
      status: row.status,
      instrument_id: unit.instrument_id,
      instrument_code: unit.instrument_code,
      instrument_name: unit.instrument_name,
      generic_name: unit.generic_name || unit.instrument_name,
      borrower_name: req.borrower_name,
      borrower_id: req.borrower_id,
      borrower_email: req.borrower_email,
      borrower_phone: req.borrower_phone,
      actual_return_date: row.actual_return_date,
      condition: row.condition,
      notes: row.notes,
      approved_at: row.approved_at,
      rejected_at: row.rejected_at
    };
  }

  async function getReturns() {
    if (isMock) {
      return loadReturns().map(item => ({ ...item, _id: item.return_id }));
    }

    const { data, error } = await db
      .from("returns")
      .select(`*, borrow_requests(${REQUEST_SELECT})`)
      .order("created_at", { ascending: false });

    if (error) throw fail(error);

    return data.map(mapReturn);
  }

  async function approveReturn(item) {
    if (!isMock) {
      const { error } = await db.rpc("approve_return", { p_return_id: item._id });
      if (error) throw fail(error);
      return;
    }

    const returns = loadReturns();
    const record = returns.find(r => r.return_id === item.return_id);

    if (!record || record.status !== "pending") throw new ApiError("return_not_pending");

    const instruments = await getInstruments();
    const unit = instruments.find(i => String(i.instrument_id) === String(record.instrument_id));

    if (!unit) throw new ApiError("unit_not_found");
    if (unit.status !== "borrowed") throw new ApiError("unit_not_borrowed");

    unit.status = record.condition === "good" ? "available" : "maintenance";
    if (record.condition === "damaged") unit.condition = "damaged";
    saveInstruments(instruments);

    record.status = "approved";
    record.approved_at = new Date().toISOString();
    saveReturnList(returns);
  }

  async function rejectReturn(item) {
    if (!isMock) {
      const { error } = await db.rpc("reject_return", { p_return_id: item._id });
      if (error) throw fail(error);
      return;
    }

    const returns = loadReturns();
    const record = returns.find(r => r.return_id === item.return_id);

    if (!record || record.status !== "pending") throw new ApiError("return_not_pending");

    record.status = "rejected";
    record.rejected_at = new Date().toISOString();
    saveReturnList(returns);
  }

  /* ---------- Inventaris ---------- */

  async function getCategories() {
    if (isMock) {
      const items = await getInstruments();
      return [...new Set(items.map(i => i.category_name).filter(Boolean))]
        .sort()
        .map(name => ({ category_name: name }));
    }

    const { data, error } = await db
      .from("categories")
      .select("category_id, category_name")
      .order("category_name");

    if (error) throw fail(error);

    return data;
  }

  /* data: field formulir. editingId null berarti instrumen baru. */
  async function saveInstrument(data, editingId) {
    if (!isMock) {
      const categories = await getCategories();
      const category = categories.find(c =>
        c.category_name.toLowerCase() === data.category_name.toLowerCase()
      );

      if (!category) throw new ApiError("category_not_found");

      const payload = {
        instrument_name: data.instrument_name,
        generic_name: data.generic_name,
        category_id: category.category_id,
        brand: data.brand || null,
        model: data.model || null,
        condition: data.condition,
        status: data.status,
        description: data.description || null
      };

      if (editingId !== null) {
        const { data: rows, error } = await db
          .from("instruments")
          .update(payload)
          .eq("instrument_id", editingId)
          .select("instrument_id");

        if (error) throw fail(error);
        if (!rows || rows.length === 0) throw new ApiError("not_admin");
        return;
      }

      const { error } = await db
        .from("instruments")
        .insert({ instrument_code: data.instrument_code, ...payload });

      if (error) throw fail(error);
      return;
    }

    let instruments = await getInstruments();

    if (editingId !== null) {
      instruments = instruments.map(item =>
        item.instrument_id === editingId ? { ...item, ...data } : item
      );
    } else {
      const nextId = Math.max(0, ...instruments.map(i => Number(i.instrument_id) || 0)) + 1;
      instruments.push({ instrument_id: nextId, ...data });
    }

    if (saveInstruments(instruments) === false) throw new ApiError("unknown");
  }

  /* ---------- Realtime ---------- */

  /* Panggil onChange (ditunda sebentar) saat ada pengajuan baru atau berubah.
     Cadangan: cek ulang tiap 30 detik saat tab terlihat, dan saat tab dibuka lagi. */
  function watch(tables, onChange) {
    let timer = null;

    const fire = () => {
      clearTimeout(timer);
      timer = setTimeout(onChange, 300);
    };

    if (isMock) {
      window.addEventListener("storage", fire);
      return;
    }

    const channel = db.channel("admin-" + Math.random().toString(36).slice(2));

    tables.forEach(table => {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, fire);
    });

    channel.subscribe();

    setInterval(() => {
      if (document.visibilityState === "visible") fire();
    }, 30000);

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") fire();
    });
  }

  return {
    isMock,
    start,
    logout,
    errorMessage,
    getRequests,
    approveRequest,
    rejectRequest,
    getReturns,
    approveReturn,
    rejectReturn,
    getCategories,
    saveInstrument,
    watch,
    get admin() { return currentAdmin; }
  };
})();
