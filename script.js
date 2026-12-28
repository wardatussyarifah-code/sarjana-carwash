
let TOKEN = "";
let USER = null;
let DATA = {};
let CURRENT_PAGE = "dashboard";

const $ = id => document.getElementById(id);

const money = n => "Rp " + Number(n || 0).toLocaleString("id-ID");

const escapeHTML = value => String(value ?? "").replace(
  /[&<>"']/g,
  c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;",
    '"':"&quot;", "'":"&#39;"
  })[c]
);

async function api(url, options = {}) {
  const response = await fetch("/api" + url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(TOKEN ? { "Authorization": "Bearer " + TOKEN } : {}),
      ...options.headers
    }
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "Terjadi kesalahan.");
  }

  return result;
}

function notify(message, error = false) {
  const toast = $("toast");
  toast.textContent = message;
  toast.className = "toast" + (error ? " error" : "");

  setTimeout(() => toast.classList.add("hidden"), 3500);
}

/* LOGIN */

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();

  const button = $("loginButton");
  button.disabled = true;
  button.textContent = "Memproses...";

  try {
    const result = await api("/login", {
      method: "POST",
      body: JSON.stringify({
        username: $("username").value,
        password: $("password").value
      })
    });

    TOKEN = result.token;
    sessionStorage.setItem("carwashToken", TOKEN);

    await loadApplication();
    $("loginError").textContent = "";

  } catch (error) {
    $("loginError").textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = "LOGIN";
  }
});

/* LOAD APPLICATION */

async function loadApplication() {
  DATA = await api("/data");
  USER = DATA.currentUser;

  $("loginPage").classList.add("hidden");
  $("appPage").classList.remove("hidden");

  $("userInfo").textContent = USER.name + " • " + USER.role;

  document.querySelectorAll(".admin-only").forEach(el => {
    el.classList.toggle("hidden", USER.role !== "Admin");
  });

  goPage("dashboard");
}

async function restoreSession() {
  const saved = sessionStorage.getItem("carwashToken");
  if (!saved) return;

  TOKEN = saved;

  try {
    await loadApplication();
  } catch {
    TOKEN = "";
    sessionStorage.removeItem("carwashToken");
  }
}

/* LOGOUT */

$("logoutButton").onclick = async () => {
  try {
    await api("/logout", { method: "POST" });
  } catch {}

  TOKEN = "";
  USER = null;
  sessionStorage.removeItem("carwashToken");

  $("appPage").classList.add("hidden");
  $("loginPage").classList.remove("hidden");
  $("password").value = "";
};

/* NAVIGASI */

$("menuButton").onclick = () => {
  $("sidebar").classList.toggle("open");
};

$("menu").addEventListener("click", e => {
  const button = e.target.closest("[data-page]");
  if (button) goPage(button.dataset.page);
});

const titles = {
  dashboard: "Dashboard",
  kasir: "Kasir & Transaksi",
  pelanggan: "Pelanggan",
  kendaraan: "Kendaraan",
  layanan: "Layanan & Paket",
  pemasukan: "Pemasukan",
  pengeluaran: "Pengeluaran",
  laporan: "Laporan Keuangan",
  shift: "Shift & Kas",
  karyawan: "Karyawan",
  absensi: "Absensi",
  pengguna: "Pengguna",
  log: "Log Aktivitas",
  pengaturan: "Pengaturan"
};

const tables = {
  pelanggan: {
    name: "Pelanggan",
    fields: {
      Nama: "text",
      No_HP: "text",
      Alamat: "textarea"
    }
  },
  kendaraan: {
    name: "Kendaraan",
    fields: {
      ID_Pelanggan: "text",
      Jenis: "select:Motor,Mobil",
      Merek: "text",
      Nomor_Polisi: "text"
    }
  },
  layanan: {
    name: "Layanan",
    fields: {
      Nama_Layanan: "text",
      Jenis_Kendaraan: "select:Motor,Mobil,Semua",
      Harga: "number",
      Durasi_Menit: "number",
      Status: "select:Aktif,Nonaktif"
    }
  },
  pemasukan: {
    name: "Pemasukan",
    fields: {
      Tanggal: "date",
      Kategori: "text",
      Keterangan: "text",
      Jumlah: "number",
      Metode: "select:Cash,QRIS,Transfer"
    }
  },
  pengeluaran: {
    name: "Pengeluaran",
    fields: {
      Tanggal: "date",
      Kategori: "text",
      Keterangan: "text",
      Jumlah: "number",
      Metode: "select:Cash,Transfer"
    }
  },
  karyawan: {
    name: "Karyawan",
    fields: {
      Nama: "text",
      No_HP: "text",
      Jabatan: "text",
      Gaji: "number",
      Status: "select:Aktif,Nonaktif"
    }
  },
  absensi: {
    name: "Absensi",
    fields: {
      ID_Karyawan: "text",
      Nama_Karyawan: "text",
      Tanggal: "date",
      Jam_Masuk: "time",
      Jam_Keluar: "time",
      Status: "select:Hadir,Izin,Sakit,Alpha",
      Catatan: "text"
    }
  },
  pengguna: {
    name: "Pengguna",
    fields: {
      Username: "text",
      Password: "password",
      Nama: "text",
      Role: "select:Admin,Kasir",
      Status: "select:Aktif,Nonaktif"
    }
  }
};

function goPage(page) {
  if (USER.role !== "Admin" &&
      ["karyawan","absensi","pengguna","log","pengaturan"].includes(page)) {
    notify("Akses khusus Admin.", true);
    return;
  }

  CURRENT_PAGE = page;

  document.querySelectorAll("[data-page]").forEach(b => {
    b.classList.toggle("active", b.dataset.page === page);
  });

  $("sidebar").classList.remove("open");
  $("pageHeading").textContent = titles[page] || page;

  renderPage();
}

async function refreshData() {
  DATA = await api("/data");
  renderPage();
}

/* DASHBOARD */

function statCard(title, value) {
  return `
    <div class="stat-card">
      <small>${escapeHTML(title)}</small>
      <h2>${value}</h2>
    </div>
  `;
}

function renderDashboard() {
  const d = DATA.dashboard || {};

  $("content").innerHTML = `
    <div class="page-title">
      <div>
        <h1>Dashboard</h1>
        <p class="muted">Ringkasan operasional SARJANA CARWASH.</p>
      </div>
      <button onclick="refreshData()">Refresh</button>
    </div>

    <div class="stats">
      ${statCard("Transaksi Hari Ini", d.transaksi || 0)}
      ${statCard("Pemasukan", money(d.pemasukan))}
      ${statCard("Pengeluaran", money(d.pengeluaran))}
      ${statCard("Pendapatan Bersih", money(d.bersih))}
      ${statCard("Motor", d.motor || 0)}
      ${statCard("Mobil", d.mobil || 0)}
      ${statCard("Transaksi Selesai", d.selesai || 0)}
      ${statCard("Sedang Diproses", d.proses || 0)}
    </div>

    <div class="panel">
      <h3>Transaksi Terbaru</h3>
      ${renderTable(
        ["ID_Transaksi","Tanggal","Nama_Pelanggan",
         "Nama_Layanan","Total","Status_Transaksi"],
        d.terbaru || [],
        "Transaksi"
      )}
    </div>
  `;
}

/* TABEL */

function renderTable(columns, rows, sheet) {
  if (!rows.length) {
    return '<p class="muted">Belum ada data.</p>';
  }

  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            ${columns.map(c => `<th>${escapeHTML(c)}</th>`).join("")}
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(row => {
            const id = row[columns[0]];
            return `
              <tr>
                ${columns.map(c => `
                  <td>${c === "Total" || c === "Harga" ||
                    c === "Jumlah" || c === "Gaji"
                    ? money(row[c])
                    : escapeHTML(row[c])}</td>
                `).join("")}
                <td>
                  <div class="action-buttons">
                    <button class="btn-light"
                      onclick="editRecord('${escapeHTML(sheet)}','${escapeHTML(id)}')">
                      Edit
                    </button>
                    <button class="btn-danger"
                      onclick="deleteRecord('${escapeHTML(sheet)}','${escapeHTML(id)}')">
                      Hapus
                    </button>
                  </div>
                </td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* DATA PAGE */

function renderDataPage(page) {
  const config = tables[page];
  const rows = DATA[config.name] || [];

  $("content").innerHTML = `
    <div class="page-title">
      <h1>${titles[page]}</h1>
      <button onclick="openForm('${page}')">+ Tambah Data</button>
    </div>

    <div class="panel">
      <div class="toolbar">
        <input id="searchData" placeholder="Cari data..."
          oninput="filterTable()">
      </div>
      <div id="tableArea">
        ${renderTable(
          Object.keys(config.fields).length
            ? [Object.keys(config.fields)[0], ...Object.keys(config.fields).slice(1)]
            : [],
          rows,
          config.name
        )}
      </div>
    </div>
  `;
}

function filterTable() {
  const term = $("searchData").value.toLowerCase();
  const config = tables[CURRENT_PAGE];
  const rows = (DATA[config.name] || []).filter(row =>
    Object.values(row).some(value =>
      String(value ?? "").toLowerCase().includes(term)
    )
  );

  $("tableArea").innerHTML = renderTable(
    Object.keys(config.fields),
    rows,
    config.name
  );
}

/* FORM */

function openForm(page, record = {}) {
  const config = tables[page];
  if (!config) return;

  const idField = {
    Pelanggan: "ID_Pelanggan",
    Kendaraan: "ID_Kendaraan",
    Layanan: "ID_Layanan",
    Pemasukan: "ID_Pemasukan",
    Pengeluaran: "ID_Pengeluaran",
    Karyawan: "ID_Karyawan",
    Absensi: "ID_Absensi",
    Pengguna: "ID_Pengguna"
  }[config.name];

  let fields = "";

  for (const [name, type] of Object.entries(config.fields)) {
    let control = "";

    if (type.startsWith("select:")) {
      control = `
        <select name="${name}" required>
          ${type.slice(7).split(",").map(v =>
            `<option ${record[name] === v ? "selected" : ""}>${v}</option>`
          ).join("")}
        </select>
      `;
    } else if (type === "textarea") {
      control = `<textarea name="${name}">${escapeHTML(record[name] || "")}</textarea>`;
    } else {
      control = `<input name="${name}" type="${type}"
        value="${escapeHTML(record[name] || "")}"
        ${name === "Password" && record[idField] ? "" : "" }
        ${name !== "Password" ? "required" : ""}>`;
    }

    fields += `
      <div class="form-group">
        <label>${escapeHTML(name.replaceAll("_"," "))}</label>
        ${control}
      </div>
    `;
  }

  $("modalHost").innerHTML = `
    <div class="modal-bg">
      <div class="modal">
        <div class="modal-header">
          <h3>${record[idField] ? "Edit" : "Tambah"} ${config.name}</h3>
          <button class="btn-danger" onclick="closeModal()">X</button>
        </div>
        <form id="recordForm">
          <div class="form-grid">${fields}</div>
          <div class="modal-footer">
            <button type="button" class="btn-light"
              onclick="closeModal()">Batal</button>
            <button type="submit">Simpan</button>
          </div>
        </form>
      </div>
    </div>
  `;

  $("recordForm").addEventListener("submit", async e => {
    e.preventDefault();

    const data = Object.fromEntries(new FormData(e.target).entries());

    if (record[idField]) data[idField] = record[idField];

    try {
      await api("/records/" + encodeURIComponent(config.name), {
        method: "POST",
        body: JSON.stringify(data)
      });

      closeModal();
      await refreshData();
      notify("Data berhasil disimpan.");
    } catch (error) {
      notify(error.message, true);
    }
  });
}

function closeModal() {
  $("modalHost").innerHTML = "";
}

function editRecord(sheet, id) {
  const page = Object.keys(tables).find(p => tables[p].name === sheet);
  if (!page) return;

  const idField = Object.keys(DATA[sheet][0] || {})[0];
  const record = (DATA[sheet] || []).find(r => r[idField] === id);

  if (record) openForm(page, record);
}

async function deleteRecord(sheet, id) {
  if (!confirm("Yakin ingin menghapus data ini?")) return;

  try {
    await api("/records/" + encodeURIComponent(sheet) +
      "/" + encodeURIComponent(id), { method: "DELETE" });

    await refreshData();
    notify("Data berhasil dihapus.");
  } catch (error) {
    notify(error.message, true);
  }
}

/* KASIR */

function renderKasir() {
  const services = (DATA.Layanan || []).filter(x => x.Status === "Aktif");

  $("content").innerHTML = `
    <div class="page-title">
      <h1>Kasir & Transaksi</h1>
    </div>

    <div class="panel">
      <h3>Buat Transaksi Baru</h3>

      <form id="transactionForm">
        <div class="form-grid">
          <div class="form-group">
            <label>Nama Pelanggan</label>
            <input name="Nama_Pelanggan" required>
          </div>
          <div class="form-group">
            <label>Nomor HP</label>
            <input name="No_HP">
          </div>
          <div class="form-group">
            <label>Jenis Kendaraan</label>
            <select name="Jenis_Kendaraan">
              <option>Motor</option>
              <option>Mobil</option>
            </select>
          </div>
          <div class="form-group">
            <label>Merek</label>
            <input name="Merek">
          </div>
          <div class="form-group">
            <label>Nomor Polisi</label>
            <input name="Nomor_Polisi">
          </div>
          <div class="form-group">
            <label>Layanan</label>
            <select name="ID_Layanan" id="serviceSelect" required>
              ${services.map(s => `
                <option value="${escapeHTML(s.ID_Layanan)}"
                  data-name="${escapeHTML(s.Nama_Layanan)}"
                  data-price="${s.Harga}">
                  ${escapeHTML(s.Nama_Layanan)} - ${money(s.Harga)}
                </option>
              `).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Jumlah</label>
            <input name="Jumlah" type="number" min="1" value="1" required>
          </div>
          <div class="form-group">
            <label>Diskon (Rp)</label>
            <input name="Diskon" type="number" min="0" value="0">
          </div>
          <div class="form-group">
            <label>Metode Pembayaran</label>
            <select name="Metode_Pembayaran">
              <option>Cash</option>
              <option>QRIS</option>
              <option>Transfer</option>
            </select>
          </div>
          <div class="form-group">
            <label>Status Pembayaran</label>
            <select name="Status_Pembayaran">
              <option>Belum Dibayar</option>
              <option>Lunas</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Catatan</label>
          <textarea name="Catatan"></textarea>
        </div>
        <button type="submit">Simpan Transaksi</button>
      </form>
    </div>

    <div class="panel">
      <h3>Daftar Transaksi</h3>
      ${renderTable(
        ["ID_Transaksi","Tanggal","Nama_Pelanggan",
         "Nama_Layanan","Total","Status_Transaksi"],
        DATA.Transaksi || [],
        "Transaksi"
      )}
    </div>
  `;

  $("transactionForm").addEventListener("submit", async e => {
    e.preventDefault();

    const form = Object.fromEntries(new FormData(e.target).entries());
    const option = $("serviceSelect").selectedOptions[0];

    form.Nama_Layanan = option.dataset.name;
    form.Harga = Number(option.dataset.price);
    form.Status_Transaksi = "Menunggu";

    try {
      await api("/records/Transaksi", {
        method: "POST",
        body: JSON.stringify(form)
      });

      await refreshData();
      notify("Transaksi berhasil disimpan.");
    } catch (error) {
      notify(error.message, true);
    }
  });
}

/* SHIFT */

async function renderShift() {
  const open = (DATA.Shift || []).find(
    x => x.ID_Kasir === USER.id && x.Status === "Buka"
  );

  $("content").innerHTML = `
    <div class="page-title"><h1>Shift & Kas</h1></div>
    <div class="panel">
      <h3>${open ? "Shift Sedang Berjalan" : "Buka Shift"}</h3>
      ${open ? `
        <p>Mulai: ${escapeHTML(open.Mulai)}</p>
        <button onclick="closeShift()">Tutup Shift</button>
      ` : `
        <form id="shiftForm">
          <div class="form-group">
            <label>Modal Awal</label>
            <input name="modal" type="number" min="0" required>
          </div>
          <button>Buka Shift</button>
        </form>
      `}
    </div>
    <div class="panel">
      <h3>Riwayat Shift</h3>
      ${renderTable(
        ["ID_Shift","Nama_Kasir","Mulai","Selesai","Status"],
        DATA.Shift || [],
        "Shift"
      )}
    </div>
  `;

  if ($("shiftForm")) {
    $("shiftForm").onsubmit = async e => {
      e.preventDefault();
      const modal = new FormData(e.target).get("modal");

      try {
        await api("/shifts/open", {
          method: "POST",
          body: JSON.stringify({ modal })
        });
        await refreshData();
        notify("Shift berhasil dibuka.");
      } catch (error) {
        notify(error.message, true);
      }
    };
  }
}

async function closeShift() {
  if (!confirm("Tutup shift sekarang?")) return;

  try {
    await api("/shifts/close", {
      method: "POST",
      body: JSON.stringify({})
    });
    await refreshData();
    notify("Shift berhasil ditutup.");
  } catch (error) {
    notify(error.message, true);
  }
}

/* LAPORAN */

async function renderLaporan() {
  const today = new Date().toISOString().slice(0,10);

  $("content").innerHTML = `
    <div class="page-title"><h1>Laporan Keuangan</h1></div>
    <div class="panel">
      <form id="reportForm" class="toolbar">
        <input type="date" name="start" value="${today}">
        <input type="date" name="end" value="${today}">
        <button>Lihat Laporan</button>
      </form>
      <div id="reportResult"></div>
    </div>
  `;

  $("reportForm").onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target).entries());

    try {
      const r = await api("/report?start=" + f.start + "&end=" + f.end);
      $("reportResult").innerHTML = `
        <div class="stats">
          ${statCard("Pemasukan", money(r.pemasukan))}
          ${statCard("Pengeluaran", money(r.pengeluaran))}
          ${statCard("Bersih", money(r.bersih))}
          ${statCard("Transaksi", r.transaksi)}
        </div>
        <button onclick="window.print()">Cetak Laporan</button>
      `;
    } catch (error) {
      notify(error.message, true);
    }
  };

  $("reportForm").requestSubmit();
}

/* PENGATURAN */

function renderPengaturan() {
  $("content").innerHTML = `
    <div class="page-title"><h1>Pengaturan</h1></div>
    <div class="panel">
      <h3>Ubah Password</h3>
      <form id="passwordForm">
        <div class="form-group">
          <label>Password Lama</label>
          <input name="oldPassword" type="password" required>
        </div>
        <div class="form-group">
          <label>Password Baru</label>
          <input name="newPassword" type="password" minlength="8" required>
        </div>
        <button>Ubah Password</button>
      </form>
    </div>
  `;

  $("passwordForm").onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target).entries());

    try {
      await api("/change-password", {
        method: "POST",
        body: JSON.stringify(f)
      });
      notify("Password berhasil diubah.");
      e.target.reset();
    } catch (error) {
      notify(error.message, true);
    }
  };
}

/* RENDER */

function renderPage() {
  if (CURRENT_PAGE === "dashboard") return renderDashboard();
  if (CURRENT_PAGE === "kasir") return renderKasir();
  if (CURRENT_PAGE === "shift") return renderShift();
  if (CURRENT_PAGE === "laporan") return renderLaporan();
  if (CURRENT_PAGE === "pengaturan") return renderPengaturan();

  if (tables[CURRENT_PAGE]) return renderDataPage(CURRENT_PAGE);

  if (CURRENT_PAGE === "log") {
    $("content").innerHTML = `
      <div class="page-title"><h1>Log Aktivitas</h1></div>
      <div class="panel">
        ${renderTable(
          ["Waktu","Nama_Pengguna","Aktivitas","Keterangan"],
          DATA.Log_Aktivitas || [],
          "Log_Aktivitas"
        )}
      </div>`;
    return;
  }

  $("content").innerHTML = "<div class='panel'>Halaman tidak tersedia.</div>";
}

restoreSession();
