
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const path = require("path");

const db = new Database(path.join(__dirname, "sarjana_carwash.db"));

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

const schemas = {
  Pengguna: {
    id: "ID_Pengguna",
    columns: {
      ID_Pengguna: "TEXT PRIMARY KEY",
      Username: "TEXT UNIQUE NOT NULL",
      Password_Hash: "TEXT NOT NULL",
      Nama: "TEXT NOT NULL",
      Role: "TEXT NOT NULL",
      Status: "TEXT DEFAULT 'Aktif'",
      Dibuat_Pada: "TEXT"
    }
  },

  Pelanggan: {
    id: "ID_Pelanggan",
    columns: {
      ID_Pelanggan: "TEXT PRIMARY KEY",
      Nama: "TEXT",
      No_HP: "TEXT",
      Alamat: "TEXT",
      Dibuat_Pada: "TEXT"
    }
  },

  Kendaraan: {
    id: "ID_Kendaraan",
    columns: {
      ID_Kendaraan: "TEXT PRIMARY KEY",
      ID_Pelanggan: "TEXT",
      Jenis: "TEXT",
      Merek: "TEXT",
      Nomor_Polisi: "TEXT",
      Dibuat_Pada: "TEXT"
    }
  },

  Layanan: {
    id: "ID_Layanan",
    columns: {
      ID_Layanan: "TEXT PRIMARY KEY",
      Nama_Layanan: "TEXT",
      Jenis_Kendaraan: "TEXT",
      Harga: "REAL DEFAULT 0",
      Durasi_Menit: "INTEGER DEFAULT 0",
      Status: "TEXT DEFAULT 'Aktif'",
      Dibuat_Pada: "TEXT"
    }
  },

  Transaksi: {
    id: "ID_Transaksi",
    columns: {
      ID_Transaksi: "TEXT PRIMARY KEY",
      Tanggal: "TEXT",
      ID_Pelanggan: "TEXT",
      Nama_Pelanggan: "TEXT",
      No_HP: "TEXT",
      ID_Kendaraan: "TEXT",
      Jenis_Kendaraan: "TEXT",
      Merek: "TEXT",
      Nomor_Polisi: "TEXT",
      ID_Layanan: "TEXT",
      Nama_Layanan: "TEXT",
      Harga: "REAL",
      Jumlah: "INTEGER",
      Subtotal: "REAL",
      Diskon: "REAL",
      Total: "REAL",
      Metode_Pembayaran: "TEXT",
      Status_Pembayaran: "TEXT",
      Status_Transaksi: "TEXT",
      Nama_Kasir: "TEXT",
      ID_Kasir: "TEXT",
      Catatan: "TEXT"
    }
  },

  Detail_Transaksi: {
    id: "ID_Detail",
    columns: {
      ID_Detail: "TEXT PRIMARY KEY",
      ID_Transaksi: "TEXT",
      ID_Layanan: "TEXT",
      Nama_Layanan: "TEXT",
      Harga: "REAL",
      Jumlah: "INTEGER",
      Subtotal: "REAL"
    }
  },

  Pembayaran: {
    id: "ID_Pembayaran",
    columns: {
      ID_Pembayaran: "TEXT PRIMARY KEY",
      ID_Transaksi: "TEXT",
      Tanggal: "TEXT",
      Jumlah: "REAL",
      Metode: "TEXT",
      Status: "TEXT",
      Dibuat_Oleh: "TEXT"
    }
  },

  Pemasukan: {
    id: "ID_Pemasukan",
    columns: {
      ID_Pemasukan: "TEXT PRIMARY KEY",
      Tanggal: "TEXT",
      Kategori: "TEXT",
      Keterangan: "TEXT",
      Jumlah: "REAL",
      Metode: "TEXT",
      Referensi_ID: "TEXT",
      Dibuat_Oleh: "TEXT"
    }
  },

  Pengeluaran: {
    id: "ID_Pengeluaran",
    columns: {
      ID_Pengeluaran: "TEXT PRIMARY KEY",
      Tanggal: "TEXT",
      Kategori: "TEXT",
      Keterangan: "TEXT",
      Jumlah: "REAL",
      Metode: "TEXT",
      Dibuat_Oleh: "TEXT"
    }
  },

  Karyawan: {
    id: "ID_Karyawan",
    columns: {
      ID_Karyawan: "TEXT PRIMARY KEY",
      Nama: "TEXT",
      No_HP: "TEXT",
      Jabatan: "TEXT",
      Gaji: "REAL",
      Status: "TEXT",
      Dibuat_Pada: "TEXT"
    }
  },

  Shift: {
    id: "ID_Shift",
    columns: {
      ID_Shift: "TEXT PRIMARY KEY",
      ID_Kasir: "TEXT",
      Nama_Kasir: "TEXT",
      Mulai: "TEXT",
      Modal_Awal: "REAL",
      Kas_Masuk: "REAL",
      Kas_Keluar: "REAL",
      Selesai: "TEXT",
      Saldo_Akhir: "REAL",
      Status: "TEXT",
      Catatan: "TEXT"
    }
  },

  Absensi: {
    id: "ID_Absensi",
    columns: {
      ID_Absensi: "TEXT PRIMARY KEY",
      ID_Karyawan: "TEXT",
      Nama_Karyawan: "TEXT",
      Tanggal: "TEXT",
      Jam_Masuk: "TEXT",
      Jam_Keluar: "TEXT",
      Status: "TEXT",
      Catatan: "TEXT"
    }
  },

  Log_Aktivitas: {
    id: "ID_Log",
    columns: {
      ID_Log: "TEXT PRIMARY KEY",
      Waktu: "TEXT",
      ID_Pengguna: "TEXT",
      Nama_Pengguna: "TEXT",
      Aktivitas: "TEXT",
      Keterangan: "TEXT"
    }
  },

  Pengaturan: {
    id: "Kunci",
    columns: {
      Kunci: "TEXT PRIMARY KEY",
      Nilai: "TEXT"
    }
  }
};

/* MEMBUAT TABEL */

for (const [name, schema] of Object.entries(schemas)) {
  const columns = Object.entries(schema.columns)
    .map(([key, type]) => `"${key}" ${type}`)
    .join(",");

  db.exec(`CREATE TABLE IF NOT EXISTS "${name}" (${columns})`);
}

/* FUNGSI DATABASE */

function getRows(table) {
  if (!schemas[table]) throw new Error("Tabel tidak dikenal.");

  return db.prepare(`SELECT * FROM "${table}"`).all();
}

function saveRow(table, record) {
  if (!schemas[table]) throw new Error("Tabel tidak dikenal.");

  const schema = schemas[table];
  const allowed = Object.keys(schema.columns);
  const data = {};

  for (const key of allowed) {
    if (record[key] !== undefined) data[key] = record[key];
  }

  const idField = schema.id;
  const id = data[idField];

  if (id && db.prepare(
    `SELECT 1 FROM "${table}" WHERE "${idField}" = ?`
  ).get(id)) {
    const fields = Object.keys(data).filter(k => k !== idField);

    if (fields.length) {
      const sql = fields.map(k => `"${k}" = ?`).join(",");

      db.prepare(
        `UPDATE "${table}" SET ${sql} WHERE "${idField}" = ?`
      ).run(...fields.map(k => data[k]), id);
    }

    return id;
  }

  const fields = Object.keys(data);
  const placeholders = fields.map(() => "?").join(",");

  db.prepare(
    `INSERT INTO "${table}" (${fields.map(k => `"${k}"`).join(",")})
     VALUES (${placeholders})`
  ).run(...fields.map(k => data[k]));

  return id;
}

function deleteRow(table, id) {
  if (!schemas[table]) throw new Error("Tabel tidak dikenal.");

  const idField = schemas[table].id;

  return db.prepare(
    `DELETE FROM "${table}" WHERE "${idField}" = ?`
  ).run(id).changes;
}

/* ADMIN AWAL */

const admin = db.prepare(
  "SELECT * FROM Pengguna WHERE Username = ?"
).get("admin");

if (!admin) {
  const passwordHash = bcrypt.hashSync("admin12345", 12);

  saveRow("Pengguna", {
    ID_Pengguna: "USR-ADMIN",
    Username: "admin",
    Password_Hash: passwordHash,
    Nama: "Administrator",
    Role: "Admin",
    Status: "Aktif",
    Dibuat_Pada: new Date().toISOString()
  });
}

/* LAYANAN AWAL */

if (getRows("Layanan").length === 0) {
  const services = [
    ["Cuci Salju Motor", "Motor", 20000, 20],
    ["Cuci Salju Mobil", "Mobil", 50000, 40],
    ["Cuci Motor Premium", "Motor", 30000, 30],
    ["Cuci Mobil Premium", "Mobil", 75000, 60],
    ["Vacuum Interior", "Mobil", 25000, 20],
    ["Semir Ban", "Semua", 10000, 10],
    ["Pembersihan Interior", "Mobil", 40000, 30]
  ];

  for (const s of services) {
    saveRow("Layanan", {
      ID_Layanan: "LYN-" + Math.random().toString(36).slice(2, 10),
      Nama_Layanan: s[0],
      Jenis_Kendaraan: s[1],
      Harga: s[2],
      Durasi_Menit: s[3],
      Status: "Aktif",
      Dibuat_Pada: new Date().toISOString()
    });
  }
}

/* PENGATURAN AWAL */

if (!getRows("Pengaturan").length) {
  saveRow("Pengaturan", {
    Kunci: "Nama_Usaha",
    Nilai: "SARJANA CARWASH"
  });

  saveRow("Pengaturan", {
    Kunci: "Alamat_Usaha",
    Nilai: "Alamat usaha Anda"
  });

  saveRow("Pengaturan", {
    Kunci: "Telepon_Usaha",
    Nilai: "08xxxxxxxxxx"
  });
}

module.exports = {
  db,
  schemas,
  getRows,
  saveRow,
  deleteRow
};
