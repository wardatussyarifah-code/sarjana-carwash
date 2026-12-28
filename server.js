
const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const path = require("path");

const {
  db,
  schemas,
  getRows,
  saveRow,
  deleteRow
} = require("./database");

const app = express();
const PORT = 3000;

app.use(express.json());

app.use(session({
  secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex"),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 1000 * 60 * 60 * 6
  }
}));

app.use(express.static(path.join(__dirname, "public")));

/* HELPER */

function makeId(prefix) {
  return prefix + "-" + crypto.randomUUID().slice(0, 8).toUpperCase();
}

function now() {
  return new Date().toISOString();
}

function number(value) {
  const n = Number(value || 0);
  return Number.isFinite(n) ? n : 0;
}

function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: "Silakan login kembali." });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (req.session.user?.role !== "Admin") {
    return res.status(403).json({ error: "Akses khusus Admin." });
  }
  next();
}

function logActivity(user, activity, description) {
  saveRow("Log_Aktivitas", {
    ID_Log: makeId("LOG"),
    Waktu: now(),
    ID_Pengguna: user.id,
    Nama_Pengguna: user.name,
    Aktivitas: activity,
    Keterangan: description
  });
}

/* LOGIN */

app.post("/api/login", (req, res) => {
  try {
    const username = String(req.body.username || "").trim();
    const password = String(req.body.password || "");

    const user = db.prepare(
      "SELECT * FROM Pengguna WHERE lower(Username) = lower(?) AND Status = 'Aktif'"
    ).get(username);

    if (!user || !bcrypt.compareSync(password, user.Password_Hash)) {
      return res.status(401).json({
        error: "Username atau password salah."
      });
    }

    req.session.user = {
      id: user.ID_Pengguna,
      name: user.Nama,
      username: user.Username,
      role: user.Role
    };

    logActivity(req.session.user, "Login", "Pengguna masuk.");

    res.json({
      success: true,
      token: "session",
      user: req.session.user
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* LOGOUT */

app.post("/api/logout", requireLogin, (req, res) => {
  logActivity(req.session.user, "Logout", "Pengguna keluar.");

  req.session.destroy(() => {
    res.json({ success: true });
  });
});

/* MEMUAT DATA */

app.get("/api/data", requireLogin, (req, res) => {
  try {
    const user = req.session.user;
    const data = {};

    const cashierTables = [
      "Pelanggan",
      "Kendaraan",
      "Layanan",
      "Transaksi",
      "Detail_Transaksi",
      "Pembayaran",
      "Pemasukan",
      "Pengeluaran",
      "Shift",
      "Absensi"
    ];

    for (const name of Object.keys(schemas)) {
      if (user.role === "Admin" || cashierTables.includes(name)) {
        data[name] = getRows(name);
      }
    }

    data.dashboard = dashboard();
    data.currentUser = user;

    res.json(data);

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* DASHBOARD */

function dashboard() {
  const transactions = getRows("Transaksi");
  const incomes = getRows("Pemasukan");
  const expenses = getRows("Pengeluaran");

  const today = new Date().toISOString().slice(0, 10);

  const sameDay = row =>
    String(row.Tanggal || "").slice(0, 10) === today;

  const todayIncomes = incomes.filter(sameDay);
  const todayExpenses = expenses.filter(sameDay);
  const todayTransactions = transactions.filter(sameDay);

  const sum = rows =>
    rows.reduce((total, row) => total + number(row.Jumlah), 0);

  const income = sum(todayIncomes);
  const expense = sum(todayExpenses);

  return {
    transaksi: todayTransactions.length,
    pemasukan: income,
    pengeluaran: expense,
    bersih: income - expense,
    motor: todayTransactions.filter(x => x.Jenis_Kendaraan === "Motor").length,
    mobil: todayTransactions.filter(x => x.Jenis_Kendaraan === "Mobil").length,
    selesai: todayTransactions.filter(x => x.Status_Transaksi === "Selesai").length,
    proses: todayTransactions.filter(x => x.Status_Transaksi === "Diproses").length,
    terbaru: transactions.slice(-8).reverse()
  };
}

/* VALIDASI TABEL */

function validTable(name) {
  return Object.prototype.hasOwnProperty.call(schemas, name);
}

function checkPermission(user, table, action) {
  if (user.role === "Admin") return true;

  const allowed = [
    "Pelanggan",
    "Kendaraan",
    "Transaksi",
    "Detail_Transaksi",
    "Pembayaran",
    "Pemasukan",
    "Pengeluaran",
    "Shift",
    "Absensi"
  ];

  if (!allowed.includes(table)) {
    throw new Error("Fitur ini khusus Admin.");
  }

  if (table === "Pengeluaran" && action === "delete") {
    throw new Error("Kasir tidak dapat menghapus pengeluaran.");
  }

  return true;
}

/* DATA UMUM */

app.post("/api/records/:table", requireLogin, (req, res) => {
  try {
    const table = req.params.table;
    const user = req.session.user;

    if (!validTable(table)) {
      throw new Error("Menu tidak dikenal.");
    }

    checkPermission(user, table, "save");

    const record = { ...req.body };
    const schema = schemas[table];
    const idField = schema.id;

    if (table === "Transaksi") {
      return saveTransaction(user, record, res);
    }

    if (table === "Pengguna") {
      if (!record[idField] && !record.Password) {
        throw new Error("Password wajib diisi.");
      }

      if (record.Password) {
        record.Password_Hash = bcrypt.hashSync(record.Password, 12);
      }

      delete record.Password;
    }

    if (!record[idField]) {
      record[idField] = makeId(table.slice(0, 3).toUpperCase());
    }

    if (schema.columns.Dibuat_Pada && !record.Dibuat_Pada) {
      record.Dibuat_Pada = now();
    }

    const id = saveRow(table, record);

    logActivity(user, "Simpan " + table, id);

    res.json({
      success: true,
      id,
      message: "Data berhasil disimpan."
    });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

/* SIMPAN TRANSAKSI */

function saveTransaction(user, record, res) {
  try {
    const price = number(record.Harga);
    const quantity = Math.max(1, number(record.Jumlah));
    const discount = Math.max(0, number(record.Diskon));

    if (!record.Nama_Pelanggan ||
        !record.Nama_Layanan ||
        !record.Jenis_Kendaraan) {
      throw new Error("Lengkapi data pelanggan, kendaraan, dan layanan.");
    }

    if (price < 0 || discount > price * quantity) {
      throw new Error("Harga atau diskon tidak valid.");
    }

    const subtotal = price * quantity;
    const total = subtotal - discount;

    const id = record.ID_Transaksi || makeId("TRX");

    const transaction = {
      ...record,
      ID_Transaksi: id,
      Tanggal: record.Tanggal || now(),
      Harga: price,
      Jumlah: quantity,
      Subtotal: subtotal,
      Diskon: discount,
      Total: total,
      Status_Pembayaran: record.Status_Pembayaran || "Belum Dibayar",
      Status_Transaksi: record.Status_Transaksi || "Menunggu",
      Nama_Kasir: user.name,
      ID_Kasir: user.id
    };

    const saveTransactionAtomic = db.transaction(() => {
      saveRow("Transaksi", transaction);

      const detail = getRows("Detail_Transaksi").find(
        x => x.ID_Transaksi === id
      );

      saveRow("Detail_Transaksi", {
        ID_Detail: detail?.ID_Detail || makeId("DTL"),
        ID_Transaksi: id,
        ID_Layanan: record.ID_Layanan || "",
        Nama_Layanan: record.Nama_Layanan,
        Harga: price,
        Jumlah: quantity,
        Subtotal: subtotal
      });

      const oldPayment = getRows("Pembayaran").find(
        x => x.ID_Transaksi === id
      );

      const oldIncome = getRows("Pemasukan").find(
        x => x.Referensi_ID === id
      );

      if (transaction.Status_Pembayaran === "Lunas") {
        saveRow("Pembayaran", {
          ID_Pembayaran: oldPayment?.ID_Pembayaran || makeId("PAY"),
          ID_Transaksi: id,
          Tanggal: transaction.Tanggal,
          Jumlah: total,
          Metode: transaction.Metode_Pembayaran || "Cash",
          Status: "Berhasil",
          Dibuat_Oleh: user.name
        });

        saveRow("Pemasukan", {
          ID_Pemasukan: oldIncome?.ID_Pemasukan || makeId("INC"),
          Tanggal: transaction.Tanggal,
          Kategori: "Cuci Kendaraan",
          Keterangan: "Transaksi " + id,
          Jumlah: total,
          Metode: transaction.Metode_Pembayaran || "Cash",
          Referensi_ID: id,
          Dibuat_Oleh: user.name
        });
      } else {
        if (oldPayment) {
          deleteRow("Pembayaran", oldPayment.ID_Pembayaran);
        }
        if (oldIncome) {
          deleteRow("Pemasukan", oldIncome.ID_Pemasukan);
        }
      }
    });

    saveTransactionAtomic();

    logActivity(user, "Simpan Transaksi", id);

    return res.json({
      success: true,
      id,
      message: "Transaksi berhasil disimpan."
    });

  } catch (error) {
    return res.status(400).json({ error: error.message });
  }
}

/* HAPUS DATA */

app.delete("/api/records/:table/:id", requireLogin, (req, res) => {
  try {
    const table = req.params.table;
    const id = req.params.id;
    const user = req.session.user;

    if (!validTable(table)) {
      throw new Error("Tabel tidak dikenal.");
    }

    checkPermission(user, table, "delete");

    if (table === "Transaksi") {
      throw new Error("Transaksi tidak boleh dihapus. Ubah statusnya.");
    }

    const changes = deleteRow(table, id);

    if (!changes) throw new Error("Data tidak ditemukan.");

    logActivity(user, "Hapus " + table, id);

    res.json({ success: true });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

/* LAPORAN */

app.get("/api/report", requireLogin, (req, res) => {
  try {
    const start = req.query.start || "";
    const end = req.query.end || "";

    const inRange = row => {
      const date = String(row.Tanggal || "").slice(0, 10);
      return (!start || date >= start) && (!end || date <= end);
    };

    const incomes = getRows("Pemasukan").filter(inRange);
    const expenses = getRows("Pengeluaran").filter(inRange);
    const transactions = getRows("Transaksi").filter(inRange);

    const sum = rows =>
      rows.reduce((a, x) => a + number(x.Jumlah), 0);

    res.json({
      pemasukan: sum(incomes),
      pengeluaran: sum(expenses),
      bersih: sum(incomes) - sum(expenses),
      transaksi: transactions.length,
      cash: sum(incomes.filter(x => x.Metode === "Cash")),
      qris: sum(incomes.filter(x => x.Metode === "QRIS")),
      inRows: incomes,
      outRows: expenses
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* SHIFT */

app.post("/api/shifts/open", requireLogin, (req, res) => {
  try {
    const user = req.session.user;

    const open = getRows("Shift").find(
      x => x.ID_Kasir === user.id && x.Status === "Buka"
    );

    if (open) throw new Error("Anda masih memiliki shift terbuka.");

    const id = makeId("SHF");

    saveRow("Shift", {
      ID_Shift: id,
      ID_Kasir: user.id,
      Nama_Kasir: user.name,
      Mulai: now(),
      Modal_Awal: number(req.body.modal),
      Kas_Masuk: 0,
      Kas_Keluar: 0,
      Status: "Buka"
    });

    logActivity(user, "Buka Shift", id);

    res.json({ success: true, id });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/api/shifts/close", requireLogin, (req, res) => {
  try {
    const user = req.session.user;

    const shift = getRows("Shift").find(
      x => x.ID_Kasir === user.id && x.Status === "Buka"
    );

    if (!shift) throw new Error("Tidak ada shift terbuka.");

    const incomes = getRows("Pemasukan").filter(
      x => x.Metode === "Cash" &&
      x.Tanggal >= shift.Mulai &&
      x.Tanggal <= now()
    );

    const expenses = getRows("Pengeluaran").filter(
      x => x.Metode === "Cash" &&
      x.Tanggal >= shift.Mulai &&
      x.Tanggal <= now()
    );

    const sum = rows =>
      rows.reduce((a, x) => a + number(x.Jumlah), 0);

    const cashIn = sum(incomes);
    const cashOut = sum(expenses);
    const balance = number(shift.Modal_Awal) + cashIn - cashOut;

    saveRow("Shift", {
      ...shift,
      Kas_Masuk: cashIn,
      Kas_Keluar: cashOut,
      Selesai: now(),
      Saldo_Akhir: balance,
      Status: "Tutup",
      Catatan: req.body.catatan || ""
    });

    logActivity(user, "Tutup Shift", shift.ID_Shift);

    res.json({ success: true, balance });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

/* UBAH PASSWORD */

app.post("/api/change-password", requireLogin, (req, res) => {
  try {
    const user = req.session.user;

    const row = db.prepare(
      "SELECT * FROM Pengguna WHERE ID_Pengguna = ?"
    ).get(user.id);

    const oldPassword = String(req.body.oldPassword || "");
    const newPassword = String(req.body.newPassword || "");

    if (!bcrypt.compareSync(oldPassword, row.Password_Hash)) {
      throw new Error("Password lama tidak sesuai.");
    }

    if (newPassword.length < 8) {
      throw new Error("Password baru minimal 8 karakter.");
    }

    const hash = bcrypt.hashSync(newPassword, 12);

    db.prepare(
      "UPDATE Pengguna SET Password_Hash = ? WHERE ID_Pengguna = ?"
    ).run(hash, user.id);

    logActivity(user, "Ubah Password", "Password diperbarui.");

    res.json({ success: true });

  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

/* HALAMAN UTAMA */

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

/* JALANKAN SERVER */

app.listen(PORT, () => {
  console.log("--------------------------------");
  console.log("SARJANA CARWASH BERHASIL DIMULAI");
  console.log("http://localhost:" + PORT);
  console.log("--------------------------------");
});

