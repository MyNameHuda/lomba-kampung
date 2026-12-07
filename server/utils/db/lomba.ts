// Lomba CRUD + PJ management + Stage system (Tutup Kualifikasi / Semi Final).
// Postgres port. Differences vs libSQL version:
//   - ? placeholders → $1, $2, $3 ...
//   - INSERT uses `RETURNING id` instead of `lastInsertRowid`
import { all, get, returningId, run, tx, type DbRow, type DbValue } from "./client";
import { toCamel, toCamelAll } from "./internal";
import type { Lomba, LombaKategoriInput, Pj } from "./types";

async function loadPjBulk(lombaId?: number): Promise<Map<number, Record<string, Pj[]>>> {
  const rows = lombaId !== undefined
    ? await all<{ lomba_id: number; kategori_id: string; pj_nama: string; pj_kontak: string | null; urutan: number }>(
        "SELECT lomba_id, kategori_id, pj_nama, pj_kontak, urutan FROM lomba_kategori WHERE lomba_id = $1 ORDER BY kategori_id, urutan",
        lombaId
      )
    : await all<{ lomba_id: number; kategori_id: string; pj_nama: string; pj_kontak: string | null; urutan: number }>(
        "SELECT lomba_id, kategori_id, pj_nama, pj_kontak, urutan FROM lomba_kategori ORDER BY lomba_id, kategori_id, urutan"
      );
  const map = new Map<number, Record<string, Pj[]>>();
  for (const r of rows) {
    let m = map.get(r.lomba_id);
    if (!m) { m = {}; map.set(r.lomba_id, m); }
    if (!m[r.kategori_id]) m[r.kategori_id] = [];
    m[r.kategori_id].push({ nama: r.pj_nama, kontak: r.pj_kontak });
  }
  return map;
}

type FaseState = {
  kual: Record<string, number | null>;
  semi: Record<string, number | null>;
};

function parseFaseState(phase: string | null | undefined): FaseState {
  const empty: FaseState = { kual: {}, semi: {} };
  if (!phase) return empty;
  try {
    const parsed = JSON.parse(phase);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return empty;

    if (parsed.kual || parsed.semi) {
      const cleanMap = (m: unknown): Record<string, number | null> => {
        if (typeof m !== 'object' || m === null) return {};
        const out: Record<string, number | null> = {};
        for (const [k, v] of Object.entries(m as Record<string, unknown>)) {
          if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
          else if (v === null) out[k] = null;
        }
        return out;
      };
      return {
        kual: cleanMap(parsed.kual),
        semi: cleanMap(parsed.semi),
      };
    }

    const kual: Record<string, number | null> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v)) kual[k] = v;
      else if (v === null) kual[k] = null;
    }
    return { kual, semi: {} };
  } catch {
    return empty;
  }
}

function attachPj<T extends { id: number }>(row: T, pjBulk: Map<number, Record<string, Pj[]>>): T & { pjByKategori: Record<string, Pj[]> } {
  return { ...row, pjByKategori: pjBulk.get(row.id) || {} };
}

function attachKategoriTutup<T extends { phase?: string | null }>(
  row: T
): T & { kategoriTutupAt: FaseState } {
  return { ...row, kategoriTutupAt: parseFaseState(row.phase) };
}

function attachJadwal<T extends { id: number }>(
  row: T,
  jadwalBulk: Map<number, Record<string, JadwalEntry>>
): T & { jadwalByKategori: Record<string, JadwalEntry> } {
  return { ...row, jadwalByKategori: jadwalBulk.get(row.id) || {} };
}

// =================== Read ===================
export async function getLomba(includeInactive = false): Promise<Lomba[]> {
  const sql = includeInactive
    ? "SELECT * FROM lomba ORDER BY urutan"
    : "SELECT * FROM lomba WHERE status = 'aktif' ORDER BY urutan";
  const [rawRows, pjBulk, jadwalBulk] = await Promise.all([
    all<DbRow>(sql),
    loadPjBulk(),
    loadJadwalBulk(),
  ]);
  const rows = toCamelAll<Lomba>(rawRows);
  return rows.map((r) => attachJadwal(attachKategoriTutup(attachPj(r, pjBulk)), jadwalBulk));
}

export async function getLombaById(id: number): Promise<Lomba | null> {
  const [rawRow, pjBulk, jadwalBulk] = await Promise.all([
    get<DbRow>("SELECT * FROM lomba WHERE id = $1", id),
    loadPjBulk(id),
    loadJadwalBulk(id),
  ]);
  const row = toCamel<Lomba>(rawRow);
  if (!row) return null;
  return attachJadwal(attachKategoriTutup(attachPj(row, pjBulk)), jadwalBulk);
}

// =================== Write ===================
export async function createLomba(data: Omit<Lomba, "id" | "createdAt" | "pjByKategori" | "kategoriTutupAt" | "jadwalByKategori">): Promise<number> {
  return await returningId<{ id: number }>(
    `INSERT INTO lomba (nama, emoji, deskripsi, syarat, kategori_eligible, status, urutan, finalis_count, phase, pendaftaran_dibuka, fase_enabled)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id`,
    data.nama,
    data.emoji,
    data.deskripsi,
    JSON.stringify(data.syarat || []),
    JSON.stringify(data.kategoriEligible || []),
    data.status,
    data.urutan,
    data.finalisCount,
    data.phase,
    data.pendaftaranDibuka ? 1 : 0,
    data.faseEnabled ? 1 : 0
  );
}

export async function setLombaKategori(lombaId: number, list: LombaKategoriInput[]): Promise<void> {
  await tx(async (q) => {
    await q.run("DELETE FROM lomba_kategori WHERE lomba_id = $1", lombaId);
    if (list.length === 0) return;

    const urutanByKat = new Map<string, number>();
    const placeholders: string[] = [];
    const params: DbValue[] = [];
    for (const pj of list) {
      const urutan = urutanByKat.get(pj.kategoriId) ?? 0;
      urutanByKat.set(pj.kategoriId, urutan + 1);
      const base = params.length;
      placeholders.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`);
      params.push(lombaId, pj.kategoriId, pj.pjNama, pj.pjKontak, urutan);
    }
    await q.run(
      `INSERT INTO lomba_kategori (lomba_id, kategori_id, pj_nama, pj_kontak, urutan)
       VALUES ${placeholders.join(", ")}`,
      ...params
    );
  });
}

export async function updateLomba(id: number, updates: Partial<Omit<Lomba, "id" | "createdAt" | "pjByKategori" | "kategoriTutupAt" | "phase" | "jadwalByKategori">>): Promise<void> {
  const map: Record<string, string> = {
    nama: "nama",
    emoji: "emoji",
    deskripsi: "deskripsi",
    status: "status",
    urutan: "urutan",
    finalisCount: "finalis_count",
    pendaftaranDibuka: "pendaftaran_dibuka",
    faseEnabled: "fase_enabled",
  };
  const sets: string[] = [];
  const vals: DbValue[] = [];
  for (const [k, v] of Object.entries(updates)) {
    if (v === undefined) continue;
    if (k === "syarat") {
      sets.push(`syarat = $${vals.length + 1}`);
      vals.push(JSON.stringify(v));
    } else if (k === "kategoriEligible") {
      sets.push(`kategori_eligible = $${vals.length + 1}`);
      vals.push(JSON.stringify(v));
    } else if (k === "pendaftaranDibuka") {
      sets.push(`pendaftaran_dibuka = $${vals.length + 1}`);
      vals.push(v ? 1 : 0);
    } else if (k === "faseEnabled") {
      sets.push(`fase_enabled = $${vals.length + 1}`);
      vals.push(v ? 1 : 0);
    } else if (map[k]) {
      sets.push(`${map[k]} = $${vals.length + 1}`);
      vals.push(v as string | number | null);
    }
  }
  if (sets.length > 0) {
    vals.push(id);
    await run(
      `UPDATE lomba SET ${sets.join(", ")} WHERE id = $${vals.length}`,
      ...vals
    );
  }
}

export async function deleteLomba(id: number): Promise<void> {
  await tx(async (q) => {
    await q.run("DELETE FROM pendaftar WHERE lomba_id = $1", id);
    await q.run("DELETE FROM lomba WHERE id = $1", id);
  });
}

// =================== Juara readiness (stage system) ===================
export type JuaraReadiness = {
  allReady: boolean;
  missingKategori: string[];
  perKategori: Record<string, { ju1: number; ju2: number; ju3: number }>;
};

// Pure in-memory readiness calculator — zero DB queries when caller already
// fetched approved pendaftar rows for a lomba.
export function computeJuaraReadinessFromRows(
  eligibleInput: string[] | null | undefined,
  rows: ReadonlyArray<{ kategoriId: string; juaraRank: number | null }>
): JuaraReadiness {
  const eligible = Array.isArray(eligibleInput) ? eligibleInput : [];
  const perKategori: Record<string, { ju1: number; ju2: number; ju3: number }> = {};
  for (const katId of eligible) {
    perKategori[katId] = { ju1: 0, ju2: 0, ju3: 0 };
  }
  for (const r of rows) {
    if (r.juaraRank == null) continue;
    const cell = perKategori[r.kategoriId];
    if (!cell) continue;
    if (r.juaraRank === 1) cell.ju1++;
    else if (r.juaraRank === 2) cell.ju2++;
    else if (r.juaraRank === 3) cell.ju3++;
  }
  const missingKategori: string[] = [];
  for (const katId of eligible) {
    const cell = perKategori[katId];
    if (cell.ju1 < 1 || cell.ju2 < 1) {
      missingKategori.push(katId);
    }
  }
  return {
    allReady: missingKategori.length === 0,
    missingKategori,
    perKategori,
  };
}

export async function getJuaraReadiness(lombaId: number): Promise<JuaraReadiness> {
  const lomba = await getLombaById(lombaId);
  if (!lomba) {
    return { allReady: false, missingKategori: [], perKategori: {} };
  }
  return getJuaraReadinessFromLomba(lomba);
}

// Single-query readiness check (replaces previous N+1 loop over countJuaraByKategori).
export async function getJuaraReadinessFromLomba(
  lomba: { id: number; kategoriEligible?: string[] | null }
): Promise<JuaraReadiness> {
  const eligible = Array.isArray(lomba.kategoriEligible) ? lomba.kategoriEligible : [];
  const perKategori: Record<string, { ju1: number; ju2: number; ju3: number }> = {};
  for (const katId of eligible) {
    perKategori[katId] = { ju1: 0, ju2: 0, ju3: 0 };
  }
  if (eligible.length > 0) {
    const rows = await all<{ kategori_id: string; juara_rank: number; c: number }>(
      `SELECT kategori_id, juara_rank, COUNT(*) as c
       FROM pendaftar
       WHERE lomba_id = $1 AND juara_rank IS NOT NULL
       GROUP BY kategori_id, juara_rank`,
      lomba.id
    );
    for (const r of rows) {
      const cell = perKategori[r.kategori_id];
      if (!cell) continue;
      if (r.juara_rank === 1) cell.ju1 = Number(r.c);
      else if (r.juara_rank === 2) cell.ju2 = Number(r.c);
      else if (r.juara_rank === 3) cell.ju3 = Number(r.c);
    }
  }
  const missingKategori: string[] = [];
  for (const katId of eligible) {
    const cell = perKategori[katId];
    if (cell.ju1 < 1 || cell.ju2 < 1) {
      missingKategori.push(katId);
    }
  }
  return {
    allReady: missingKategori.length === 0,
    missingKategori,
    perKategori,
  };
}

export async function markLombaSelesai(lombaId: number): Promise<boolean> {
  const res = await run(
    "UPDATE lomba SET status = 'selesai' WHERE id = $1 AND status = 'aktif'",
    lombaId
  );
  return res.changes > 0;
}

// =================== Per-kategori Tutup Kualifikasi / Semi Final ===================
// All phase transitions lock the lomba row (`FOR UPDATE`) inside tx() so
// concurrent clicks on different categories can never overwrite each other's JSON.
export async function tutupKualifikasiKategori(
  lombaId: number,
  kategoriId: string
): Promise<boolean> {
  return await tx(async (q) => {
    const row = await q.one<{ status: string; phase: string | null }>(
      "SELECT status, phase FROM lomba WHERE id = $1 FOR UPDATE",
      lombaId
    );
    if (!row || row.status === "selesai") return false;

    const countsRow = await q.one<{ pending: number; total: number }>(
      `SELECT
         COUNT(*) FILTER (WHERE is_finalist IS NULL) as pending,
         COUNT(*) as total
       FROM pendaftar
       WHERE lomba_id = $1 AND kategori_id = $2 AND status = 'disetujui'`,
      lombaId,
      kategoriId
    );
    if ((countsRow?.total ?? 0) === 0 || (countsRow?.pending ?? 0) > 0) return false;

    const state = parseFaseState(row.phase);
    state.kual[kategoriId] = Date.now();
    await q.run("UPDATE lomba SET phase = $1 WHERE id = $2", JSON.stringify(state), lombaId);
    return true;
  });
}

export async function bukaKualifikasiKategori(
  lombaId: number,
  kategoriId: string
): Promise<boolean> {
  return await tx(async (q) => {
    const row = await q.one<{ status: string; phase: string | null }>(
      "SELECT status, phase FROM lomba WHERE id = $1 FOR UPDATE",
      lombaId
    );
    if (!row || row.status === "selesai") return false;

    const juaraRow = await q.one<{ c: number }>(
      `SELECT COUNT(*) as c FROM pendaftar
       WHERE lomba_id = $1 AND kategori_id = $2 AND juara_rank IS NOT NULL`,
      lombaId,
      kategoriId
    );
    if ((juaraRow?.c ?? 0) > 0) return false;

    const state = parseFaseState(row.phase);
    // In 3-phase lomba, must reopen Semi Final before reopening Kualifikasi.
    if (state.semi[kategoriId] != null) return false;
    delete state.kual[kategoriId];
    await q.run("UPDATE lomba SET phase = $1 WHERE id = $2", JSON.stringify(state), lombaId);
    return true;
  });
}

export async function tutupSemiFinal(
  lombaId: number,
  kategoriId: string
): Promise<boolean> {
  return await tx(async (q) => {
    const lombaRow = await q.one<{ status: string; fase_enabled: number | null; phase: string | null }>(
      "SELECT status, fase_enabled, phase FROM lomba WHERE id = $1 FOR UPDATE",
      lombaId
    );
    if (!lombaRow || lombaRow.status === "selesai" || lombaRow.fase_enabled !== 1) return false;

    const state = parseFaseState(lombaRow.phase);
    if (state.kual[kategoriId] == null) return false;

    const countsRow = await q.one<{ pending: number; total: number }>(
      `SELECT
         COUNT(*) FILTER (WHERE is_semi_finalist IS NULL) as pending,
         COUNT(*) as total
       FROM pendaftar
       WHERE lomba_id = $1 AND kategori_id = $2 AND status = 'disetujui'
         AND is_finalist = 1`,
      lombaId,
      kategoriId
    );
    if ((countsRow?.total ?? 0) === 0 || (countsRow?.pending ?? 0) > 0) return false;

    state.semi[kategoriId] = Date.now();
    await q.run("UPDATE lomba SET phase = $1 WHERE id = $2", JSON.stringify(state), lombaId);
    return true;
  });
}

export async function bukaSemiFinal(
  lombaId: number,
  kategoriId: string
): Promise<boolean> {
  return await tx(async (q) => {
    const phaseRow = await q.one<{ status: string; phase: string | null }>(
      "SELECT status, phase FROM lomba WHERE id = $1 FOR UPDATE",
      lombaId
    );
    if (!phaseRow || phaseRow.status === "selesai") return false;

    const juaraRow = await q.one<{ c: number }>(
      `SELECT COUNT(*) as c FROM pendaftar
       WHERE lomba_id = $1 AND kategori_id = $2 AND juara_rank IS NOT NULL`,
      lombaId,
      kategoriId
    );
    if ((juaraRow?.c ?? 0) > 0) return false;

    const state = parseFaseState(phaseRow.phase);
    delete state.semi[kategoriId];
    await q.run("UPDATE lomba SET phase = $1 WHERE id = $2", JSON.stringify(state), lombaId);
    return true;
  });
}

// =================== Jadwal Pelaksanaan (per-kategori) ===================
type JadwalEntry = {
  kategoriId: string;
  tanggal: number | null;
  jam: string | null;
};

async function loadJadwalBulk(lombaId?: number): Promise<Map<number, Record<string, JadwalEntry>>> {
  try {
    const rows = lombaId !== undefined
      ? await all<{ lomba_id: number; kategori_id: string; tanggal: number | null; jam: string | null }>(
          "SELECT lomba_id, kategori_id, tanggal, jam FROM lomba_jadwal WHERE lomba_id = $1 AND (tanggal IS NOT NULL OR jam IS NOT NULL)",
          lombaId
        )
      : await all<{ lomba_id: number; kategori_id: string; tanggal: number | null; jam: string | null }>(
          "SELECT lomba_id, kategori_id, tanggal, jam FROM lomba_jadwal WHERE tanggal IS NOT NULL OR jam IS NOT NULL"
        );
    const map = new Map<number, Record<string, JadwalEntry>>();
    for (const r of rows) {
      let inner = map.get(r.lomba_id);
      if (!inner) { inner = {}; map.set(r.lomba_id, inner); }
      inner[r.kategori_id] = {
        kategoriId: r.kategori_id,
        tanggal: r.tanggal,
        jam: r.jam,
      };
    }
    return map;
  } catch (e) {
    console.error("[loadJadwalBulk]", e);
    return new Map();
  }
}

export async function setLombaJadwal(lombaId: number, list: JadwalEntry[]): Promise<void> {
  const valid = list.filter((j) => j.tanggal !== null || j.jam !== null);
  await tx(async (q) => {
    await q.run("DELETE FROM lomba_jadwal WHERE lomba_id = $1", lombaId);
    if (valid.length === 0) return;

    const placeholders: string[] = [];
    const params: DbValue[] = [];
    for (const j of valid) {
      const base = params.length;
      placeholders.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`);
      params.push(lombaId, j.kategoriId, j.tanggal, j.jam);
    }
    await q.run(
      `INSERT INTO lomba_jadwal (lomba_id, kategori_id, tanggal, jam)
       VALUES ${placeholders.join(", ")}
       ON CONFLICT (lomba_id, kategori_id) DO UPDATE SET
         tanggal = EXCLUDED.tanggal,
         jam = EXCLUDED.jam`,
      ...params
    );
  });
}
