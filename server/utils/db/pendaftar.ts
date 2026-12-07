// Pendaftar CRUD + counts + display grouping + Juara/finalist/semi-finalist.
// Postgres port. Differences vs SQLite/libSQL version:
//   - ? placeholders → $1, $2, $3 ...
//   - `substr(nomor, 10)` → `SUBSTRING(nomor FROM 10)` (Postgres is 1-based)
//   - INSERT uses `RETURNING id` instead of `lastInsertRowid`
//   - `unixepoch()` → `EXTRACT(EPOCH FROM NOW())::bigint`
//   - `getClient().execute({sql, args})` → `getPool().query(sql, args)`
import { all, get, run, tx, type DbRow, type DbValue, type TxClient } from "./client";
import { toCamel, toCamelAll } from "./internal";
import { getKategori } from "./kategori";
import type { DisplaySection, JenisKelamin, Kategori, Pendaftar, PendaftarStatus } from "./types";

function currentJakartaYear(): number {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
  }).format(new Date());
  return Number(formatted) || new Date().getUTCFullYear();
}

// Atomically allocate `count` consecutive registration numbers for `year`
// using the `nomor_counter` table inside an active transaction.
async function allocateNomorRange(
  q: TxClient,
  year: number,
  count: number
): Promise<{ start: number; end: number }> {
  const row = await q.one<{ last_num: number }>(
    `INSERT INTO nomor_counter (year, last_num)
     VALUES ($1, $2)
     ON CONFLICT (year) DO UPDATE
       SET last_num = nomor_counter.last_num + $2
     RETURNING last_num`,
    year,
    count
  );
  const end = Number(row?.last_num ?? count);
  return { start: end - count + 1, end };
}

function formatNomor(year: number, seq: number): string {
  return `LMB-${year}-${String(seq).padStart(4, "0")}`;
}

// =================== Read ===================
export async function getPendaftar(): Promise<Pendaftar[]> {
  const rows = await all("SELECT * FROM pendaftar ORDER BY created_at DESC");
  return toCamelAll<Pendaftar>(rows);
}

// =================== Filtered reads (avoid loading all rows) ===================

// Read pendaftar filtered by status at SQL level. Pass `limit` for top-N queries.
export async function getPendaftarByStatus(
  status: PendaftarStatus,
  limit?: number
): Promise<Pendaftar[]> {
  const sql = limit
    ? "SELECT * FROM pendaftar WHERE status = $1 ORDER BY created_at DESC LIMIT $2"
    : "SELECT * FROM pendaftar WHERE status = $1 ORDER BY created_at DESC";
  const args = limit ? [status, limit] : [status];
  return toCamelAll<Pendaftar>(await all<DbRow>(sql, ...args));
}

// Read recent pendaftar (any status), ordered by created_at DESC. For dashboard.
export async function getRecentPendaftar(limit: number): Promise<Pendaftar[]> {
  const rows = await all<DbRow>(
    "SELECT * FROM pendaftar ORDER BY created_at DESC LIMIT $1",
    limit
  );
  return toCamelAll<Pendaftar>(rows);
}

// Single-query count for ALL pendaftar statuses. Replaces 4 separate
// countPendaftarByStatus() round-trips on the dashboard.
export async function getPendaftarCountsByStatus(): Promise<{
  total: number;
  pending: number;
  disetujui: number;
  ditolak: number;
}> {
  const rows = await all<{ status: string; c: number }>(
    "SELECT status, COUNT(*) as c FROM pendaftar GROUP BY status"
  );
  const out = { total: 0, pending: 0, disetujui: 0, ditolak: 0 };
  for (const r of rows) {
    const n = Number(r.c);
    out.total += n;
    if (r.status === "pending") out.pending = n;
    else if (r.status === "disetujui") out.disetujui = n;
    else if (r.status === "ditolak") out.ditolak = n;
  }
  return out;
}

// Batched per-lomba count by status. Returns { [lombaId]: { disetujui, pending, total } }
// where total = all pendaftar except 'ditolak'. Single query for all lomba.
export async function getPendaftarCountsByLombaBatch(
  lombaIds: number[]
): Promise<Map<number, { disetujui: number; pending: number; total: number }>> {
  const map = new Map<number, { disetujui: number; pending: number; total: number }>();
  for (const id of lombaIds) map.set(id, { disetujui: 0, pending: 0, total: 0 });
  if (lombaIds.length === 0) return map;
  const rows = await all<{ lomba_id: number; status: string; c: number }>(
    "SELECT lomba_id, status, COUNT(*) as c FROM pendaftar WHERE lomba_id = ANY($1) GROUP BY lomba_id, status",
    lombaIds
  );
  for (const r of rows) {
    const m = map.get(Number(r.lomba_id));
    if (!m) continue;
    const n = Number(r.c);
    if (r.status === "disetujui") m.disetujui = n;
    else if (r.status === "pending") m.pending = n;
    if (r.status !== "ditolak") m.total += n;
  }
  return map;
}

// Single unparameterized GROUP BY query for all lomba + overall status totals.
// Allows dashboard and peserta-list to run in 1 parallel wave with getLomba().
export async function getPendaftarCountsByLombaAll(): Promise<{
  byLomba: Map<number, { disetujui: number; pending: number; total: number }>;
  totals: { total: number; pending: number; disetujui: number; ditolak: number };
}> {
  const rows = await all<{ lomba_id: number; status: string; c: number }>(
    "SELECT lomba_id, status, COUNT(*) as c FROM pendaftar GROUP BY lomba_id, status"
  );
  const byLomba = new Map<number, { disetujui: number; pending: number; total: number }>();
  const totals = { total: 0, pending: 0, disetujui: 0, ditolak: 0 };
  for (const r of rows) {
    const n = Number(r.c);
    totals.total += n;
    if (r.status === "pending") totals.pending += n;
    else if (r.status === "disetujui") totals.disetujui += n;
    else if (r.status === "ditolak") totals.ditolak += n;

    const lid = Number(r.lomba_id);
    let m = byLomba.get(lid);
    if (!m) { m = { disetujui: 0, pending: 0, total: 0 }; byLomba.set(lid, m); }
    if (r.status === "disetujui") m.disetujui += n;
    else if (r.status === "pending") m.pending += n;
    if (r.status !== "ditolak") m.total += n;
  }
  return { byLomba, totals };
}

export async function getPendaftarByLomba(lombaId: number, status?: PendaftarStatus): Promise<Pendaftar[]> {
  const sql = status
    ? "SELECT * FROM pendaftar WHERE lomba_id = $1 AND status = $2 ORDER BY nomor"
    : "SELECT * FROM pendaftar WHERE lomba_id = $1 ORDER BY nomor";
  const params: DbValue[] = status ? [lombaId, status] : [lombaId];
  const rows = await all<DbRow>(sql, ...params);
  return toCamelAll<Pendaftar>(rows);
}

export async function getPendaftarByNomor(nomor: string): Promise<Pendaftar | null> {
  return toCamel<Pendaftar>(await get<DbRow>("SELECT * FROM pendaftar WHERE nomor = $1", nomor));
}

// =================== Write ===================
export async function createPendaftar(
  data: Omit<Pendaftar, "id" | "nomor" | "createdAt" | "updatedAt" | "status" | "alasanTolak" | "hadir" | "juaraRank" | "isFinalist" | "isSemiFinalist"> & {
    status?: PendaftarStatus;
    alasanTolak?: string | null;
    hadir?: boolean;
    juaraRank?: 1 | 2 | 3 | null;
    isFinalist?: 0 | 1 | null;
    isSemiFinalist?: 0 | 1 | null;
  }
): Promise<{ id: number; nomor: string }> {
  const year = currentJakartaYear();
  return await tx(async (q) => {
    const { start } = await allocateNomorRange(q, year, 1);
    const nomor = formatNomor(year, start);
    const inserted = await q.one<{ id: number }>(
      `INSERT INTO pendaftar (nomor, nama, no_wa, jenis_kelamin, kategori_id, umur, lomba_id, status, sumber, hadir)
       VALUES ($1, $2, NULL, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id`,
      nomor,
      data.nama,
      data.jenisKelamin,
      data.kategoriId,
      data.umur,
      data.lombaId,
      data.status ?? "pending",
      data.sumber,
      data.hadir ? 1 : 0
    );
    return { id: Number(inserted?.id ?? 0), nomor };
  });
}

export async function updatePendaftar(id: number, updates: Partial<Pendaftar>): Promise<void> {
  const sets: string[] = [];
  const vals: DbValue[] = [];
  const assignedCols = new Set<string>();
  const map: Record<keyof Pendaftar, string> = {
    id: "id",
    nomor: "nomor",
    nama: "nama",
    jenisKelamin: "jenis_kelamin",
    kategoriId: "kategori_id",
    umur: "umur",
    lombaId: "lomba_id",
    status: "status",
    alasanTolak: "alasan_tolak",
    sumber: "sumber",
    hadir: "hadir",
    juaraRank: "juara_rank",
    isFinalist: "is_finalist",
    isSemiFinalist: "is_semi_finalist",
    createdAt: "created_at",
    updatedAt: "updated_at",
  };
  const shouldClearStage = updates.status === "ditolak" || updates.status === "pending";
  for (const [k, v] of Object.entries(updates)) {
    if (v === undefined) continue;
    if (k === "id" || k === "createdAt" || k === "updatedAt") continue;
    const colName = map[k as keyof Pendaftar];
    if (!colName) continue;
    if (shouldClearStage && (colName === "juara_rank" || colName === "is_finalist" || colName === "is_semi_finalist")) {
      continue;
    }
    const paramIdx = vals.length + 1;
    assignedCols.add(colName);
    if (k === "hadir") {
      sets.push(`hadir = $${paramIdx}`);
      vals.push(v ? 1 : 0);
    } else {
      sets.push(`${colName} = $${paramIdx}`);
      vals.push(v as string | number | null);
    }
  }
  if (shouldClearStage) {
    if (!assignedCols.has("juara_rank")) sets.push("juara_rank = NULL");
    if (!assignedCols.has("is_finalist")) sets.push("is_finalist = NULL");
    if (!assignedCols.has("is_semi_finalist")) sets.push("is_semi_finalist = NULL");
  }
  if (sets.length === 0) return;
  sets.push("updated_at = EXTRACT(EPOCH FROM NOW())::bigint");
  const whereIdx = vals.length + 1;
  vals.push(id);
  await run(
    `UPDATE pendaftar SET ${sets.join(", ")} WHERE id = $${whereIdx}`,
    ...vals
  );
}

export async function bulkUpdatePendaftarStatus(
  ids: number[],
  status: PendaftarStatus,
  alasanTolak?: string | null
): Promise<number> {
  if (ids.length === 0) return 0;
  if (status === "ditolak") {
    const res = await run(
      `UPDATE pendaftar
       SET status = 'ditolak',
           alasan_tolak = $2,
           juara_rank = NULL,
           is_finalist = NULL,
           is_semi_finalist = NULL,
           updated_at = EXTRACT(EPOCH FROM NOW())::bigint
       WHERE id = ANY($1)`,
      ids,
      alasanTolak ?? null
    );
    return res.changes;
  }
  if (status === "pending") {
    const res = await run(
      `UPDATE pendaftar
       SET status = 'pending',
           juara_rank = NULL,
           is_finalist = NULL,
           is_semi_finalist = NULL,
           updated_at = EXTRACT(EPOCH FROM NOW())::bigint
       WHERE id = ANY($1)`,
      ids
    );
    return res.changes;
  }
  const res = await run(
    `UPDATE pendaftar
     SET status = 'disetujui',
         alasan_tolak = NULL,
         updated_at = EXTRACT(EPOCH FROM NOW())::bigint
     WHERE id = ANY($1)`,
    ids
  );
  return res.changes;
}

export async function bulkDeletePendaftar(ids: number[]): Promise<number> {
  if (ids.length === 0) return 0;
  const res = await run("DELETE FROM pendaftar WHERE id = ANY($1)", ids);
  return res.changes;
}

export async function deletePendaftar(id: number): Promise<void> {
  await run("DELETE FROM pendaftar WHERE id = $1", id);
}

export async function bulkCopyPendaftar(
  sourceLombaId: number,
  targetLombaId: number,
  targetEligibleKategori: string[]
): Promise<{ copied: number; skippedDuplicate: number; skippedKategori: number; copiedIds: number[] }> {
  const year = currentJakartaYear();
  return await tx(async (q) => {
    const sourceRows = toCamelAll<Pendaftar>(
      await q.query<DbRow>(
        "SELECT * FROM pendaftar WHERE lomba_id = $1 AND status = 'disetujui' ORDER BY nomor",
        sourceLombaId
      )
    );
    if (sourceRows.length === 0) {
      return { copied: 0, skippedDuplicate: 0, skippedKategori: 0, copiedIds: [] };
    }

    // Ignore 'ditolak' rows in target so rejected entries never block valid copies.
    const targetRows = await q.query<{ nama: string; kategori_id: string }>(
      "SELECT nama, kategori_id FROM pendaftar WHERE lomba_id = $1 AND status != 'ditolak'",
      targetLombaId
    );
    const eligibleSet = new Set(targetEligibleKategori);
    const dedupKey = (kategoriId: string, nama: string) =>
      `${kategoriId}|${nama.trim().toLowerCase()}`;
    const existingKeys = new Set(targetRows.map((p) => dedupKey(p.kategori_id, p.nama)));

    let skippedDuplicate = 0;
    let skippedKategori = 0;
    const toInsert: Pendaftar[] = [];
    for (const src of sourceRows) {
      if (!eligibleSet.has(src.kategoriId)) {
        skippedKategori++;
        continue;
      }
      const key = dedupKey(src.kategoriId, src.nama);
      if (existingKeys.has(key)) {
        skippedDuplicate++;
        continue;
      }
      existingKeys.add(key);
      toInsert.push(src);
    }

    if (toInsert.length === 0) {
      return { copied: 0, skippedDuplicate, skippedKategori, copiedIds: [] };
    }

    // Reserve all K registration numbers in 1 atomic query, then insert all K rows in 1 batch.
    const { start } = await allocateNomorRange(q, year, toInsert.length);
    const placeholders: string[] = [];
    const params: DbValue[] = [];
    for (let i = 0; i < toInsert.length; i++) {
      const src = toInsert[i];
      const nomor = formatNomor(year, start + i);
      const base = params.length;
      placeholders.push(
        `($${base + 1}, $${base + 2}, NULL, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, 'disetujui', 'manual', 1)`
      );
      params.push(nomor, src.nama, src.jenisKelamin, src.kategoriId, src.umur, targetLombaId);
    }

    const inserted = await q.query<{ id: number }>(
      `INSERT INTO pendaftar (nomor, nama, no_wa, jenis_kelamin, kategori_id, umur, lomba_id, status, sumber, hadir)
       VALUES ${placeholders.join(", ")}
       RETURNING id`,
      ...params
    );
    const copiedIds = inserted.map((r) => Number(r.id));
    return { copied: copiedIds.length, skippedDuplicate, skippedKategori, copiedIds };
  });
}

// =================== Counts ===================
export async function countLombaAktif(): Promise<number> {
  const row = await get<{ c: number }>("SELECT COUNT(*) as c FROM lomba WHERE status = 'aktif'");
  return Number(row?.c ?? 0);
}

export async function countPendaftarByStatus(status: PendaftarStatus): Promise<number> {
  const row = await get<{ c: number }>("SELECT COUNT(*) as c FROM pendaftar WHERE status = $1", status);
  return Number(row?.c ?? 0);
}

export async function countAllPendaftar(): Promise<number> {
  const row = await get<{ c: number }>("SELECT COUNT(*) as c FROM pendaftar");
  return Number(row?.c ?? 0);
}

// Mirror countPendaftarByLomba's `status != 'ditolak'` filter so admin
// counts stay self-consistent. See Kupas Telor Puyuh incident 2026-08-10.
export async function countPendaftarHadir(lombaId?: number): Promise<number> {
  const row = lombaId
    ? await get<{ c: number }>("SELECT COUNT(*) as c FROM pendaftar WHERE hadir = 1 AND lomba_id = $1 AND status != 'ditolak'", lombaId)
    : await get<{ c: number }>("SELECT COUNT(*) as c FROM pendaftar WHERE hadir = 1 AND status != 'ditolak'");
  return Number(row?.c ?? 0);
}

export async function countPendaftarByLomba(lombaId: number, status?: PendaftarStatus): Promise<number> {
  const row = status
    ? await get<{ c: number }>("SELECT COUNT(*) as c FROM pendaftar WHERE lomba_id = $1 AND status = $2", lombaId, status)
    : await get<{ c: number }>(
        "SELECT COUNT(*) as c FROM pendaftar WHERE lomba_id = $1 AND status != 'ditolak'",
        lombaId
      );
  return Number(row?.c ?? 0);
}

// Batched variant — single SQL roundtrip for N lomba. Replaces the N+1 pattern
// where each lomba got its own COUNT(*). On Neon pooler (max=1 per Vercel
// instance) the N+1 pattern serialized 21 queries to ~10s for a 21-lomba home
// page. This version runs 1 query for all of them.
//
// pg requires JS arrays to be wrapped in an extra `[]` for parameter binding —
// the inner array becomes the Postgres int[] value.
export async function countPendaftarByLombaBatch(
  lombaIds: number[],
  status?: PendaftarStatus
): Promise<Map<number, number>> {
  const map = new Map<number, number>();
  if (lombaIds.length === 0) return map;
  let rows: Array<{ lomba_id: number; c: number }>;
  if (status) {
    rows = await all<{ lomba_id: number; c: number }>(
      "SELECT lomba_id, COUNT(*) as c FROM pendaftar WHERE lomba_id = ANY($1) AND status = $2 GROUP BY lomba_id",
      lombaIds,
      status
    );
  } else {
    rows = await all<{ lomba_id: number; c: number }>(
      "SELECT lomba_id, COUNT(*) as c FROM pendaftar WHERE lomba_id = ANY($1) AND status != 'ditolak' GROUP BY lomba_id",
      lombaIds
    );
  }
  for (const r of rows) {
    map.set(Number(r.lomba_id), Number(r.c));
  }
  return map;
}

// =================== Public grouping ===================
type SectionKind = "balita" | "anak" | "dewasa";
function sectionForKategori(k: { min: number; max: number }): SectionKind {
  if (k.min < 5) return "balita";
  if (k.min < 18) return "anak";
  return "dewasa";
}

// Pure in-memory grouping helper — zero DB queries when caller already has
// approved pendaftar rows and kategori list.
export function groupApprovedPendaftar(
  rows: ReadonlyArray<{ nama: string; umur: number; jenisKelamin: JenisKelamin; kategoriId: string; createdAt: number }>,
  kats: ReadonlyArray<Kategori>
): {
  balita: { nama: string; umur: number }[];
  anakL: { nama: string; umur: number }[];
  anakP: { nama: string; umur: number }[];
  dewasa: { nama: string; umur: number }[];
  sections: DisplaySection[];
} {
  const katMap = new Map(kats.map((k) => [k.id, k]));

  const balita: Array<typeof rows[number]> = [];
  const anakL: Array<typeof rows[number]> = [];
  const anakP: Array<typeof rows[number]> = [];
  const dewasa: Array<typeof rows[number]> = [];

  for (const r of rows) {
    const k = katMap.get(r.kategoriId);
    if (!k) continue;
    const sec = sectionForKategori(k);
    if (sec === "balita") balita.push(r);
    else if (sec === "anak") {
      if (r.jenisKelamin === "L") anakL.push(r);
      else anakP.push(r);
    } else dewasa.push(r);
  }

  const sortByUmur = (a: typeof rows[number], b: typeof rows[number]) =>
    a.umur - b.umur || a.createdAt - b.createdAt || 0;
  const sortByDaftar = (a: typeof rows[number], b: typeof rows[number]) =>
    a.createdAt - b.createdAt || 0;
  balita.sort(sortByUmur);
  anakL.sort(sortByUmur);
  anakP.sort(sortByUmur);
  dewasa.sort(sortByDaftar);

  function rangeFor(section: SectionKind, fallback: string): string {
    const katsInSection = kats.filter((k) => sectionForKategori(k) === section);
    if (katsInSection.length === 0) return fallback;
    const lo = Math.min(...katsInSection.map((k) => k.min));
    const hi = Math.max(...katsInSection.map((k) => k.max));
    if (hi >= 999) return `${lo}+ tahun`;
    return `${lo}–${hi} tahun`;
  }

  const buildPeserta = (arr: Array<typeof rows[number]>) =>
    arr.map((r) => ({ nama: r.nama, umur: r.umur, jenisKelamin: r.jenisKelamin, kategoriId: r.kategoriId }));

  const findBalitaNama = () => kats.find((k) => sectionForKategori(k) === "balita")?.nama || "Balita";
  const findAnakL = () => kats.find((k) => k.id === "k_anak_l")?.nama || "Anak (Laki-laki)";
  const findAnakP = () => kats.find((k) => k.id === "k_anak_p")?.nama || "Anak (Perempuan)";
  const findDewasaNama = () => kats.find((k) => k.min >= 18)?.nama || "Dewasa";

  const sections: DisplaySection[] = [];
  if (balita.length > 0) {
    sections.push({ key: "balita", title: findBalitaNama(), rangeLabel: rangeFor("balita", "0–4 tahun"), peserta: buildPeserta(balita) });
  }
  if (anakL.length > 0) {
    sections.push({ key: "anakL", title: findAnakL(), rangeLabel: rangeFor("anak", "5–17 tahun"), peserta: buildPeserta(anakL) });
  }
  if (anakP.length > 0) {
    sections.push({ key: "anakP", title: findAnakP(), rangeLabel: rangeFor("anak", "5–17 tahun"), peserta: buildPeserta(anakP) });
  }
  if (dewasa.length > 0) {
    sections.push({ key: "dewasa", title: findDewasaNama(), rangeLabel: rangeFor("dewasa", "18+ tahun"), peserta: buildPeserta(dewasa) });
  }

  return {
    balita: balita.map((r) => ({ nama: r.nama, umur: r.umur })),
    anakL: anakL.map((r) => ({ nama: r.nama, umur: r.umur })),
    anakP: anakP.map((r) => ({ nama: r.nama, umur: r.umur })),
    dewasa: dewasa.map((r) => ({ nama: r.nama, umur: r.umur })),
    sections,
  };
}

export async function groupPendaftarForLomba(lombaId: number): Promise<{
  balita: { nama: string; umur: number }[];
  anakL: { nama: string; umur: number }[];
  anakP: { nama: string; umur: number }[];
  dewasa: { nama: string; umur: number }[];
  sections: DisplaySection[];
}> {
  const [rows, kats] = await Promise.all([
    getPendaftarByLomba(lombaId, "disetujui"),
    getKategori(),
  ]);
  return groupApprovedPendaftar(rows, kats);
}

// =================== Juara (stage system MVP) ===================
type JuaraSlim = {
  pendaftarId: number;
  nama: string;
  kategoriId: string;
  juaraRank: 1 | 2 | 3;
  umur: number;
  jenisKelamin: JenisKelamin;
};

export async function setJuaraRank(
  lombaId: number,
  pendaftarId: number,
  rank: number
): Promise<{ lombaId: number; kategoriId: string; rank: number } | null> {
  return await tx(async (q) => {
    const lombaRow = await q.one<{ status: string }>(
      "SELECT status FROM lomba WHERE id = $1 FOR UPDATE",
      lombaId
    );
    if (!lombaRow || lombaRow.status === "selesai") return null;

    const p = await q.one<{ lomba_id: number; kategori_id: string }>(
      `SELECT lomba_id, kategori_id FROM pendaftar
       WHERE id = $1 AND lomba_id = $2 AND status = 'disetujui'`,
      pendaftarId,
      lombaId
    );
    if (!p) return null;

    await q.run(
      `UPDATE pendaftar
       SET juara_rank = NULL, updated_at = EXTRACT(EPOCH FROM NOW())::bigint
       WHERE lomba_id = $1 AND kategori_id = $2 AND juara_rank = $3 AND id != $4`,
      p.lomba_id,
      p.kategori_id,
      rank,
      pendaftarId
    );
    await q.run(
      `UPDATE pendaftar
       SET juara_rank = $1, updated_at = EXTRACT(EPOCH FROM NOW())::bigint
       WHERE id = $2 AND lomba_id = $3`,
      rank,
      pendaftarId,
      lombaId
    );
    return { lombaId: p.lomba_id, kategoriId: p.kategori_id, rank };
  });
}

export async function clearJuaraRank(
  lombaId: number,
  pendaftarId: number
): Promise<boolean> {
  return await tx(async (q) => {
    const lombaRow = await q.one<{ status: string }>(
      "SELECT status FROM lomba WHERE id = $1 FOR UPDATE",
      lombaId
    );
    if (!lombaRow || lombaRow.status === "selesai") return false;

    const res = await q.run(
      `UPDATE pendaftar
       SET juara_rank = NULL, updated_at = EXTRACT(EPOCH FROM NOW())::bigint
       WHERE id = $1 AND lomba_id = $2`,
      pendaftarId,
      lombaId
    );
    return res.changes > 0;
  });
}

export async function getJuaraByLomba(
  lombaId: number
): Promise<Record<string, JuaraSlim[]>> {
  const rows = await all<{
    id: number;
    nama: string;
    kategori_id: string;
    juara_rank: number;
    umur: number;
    jenis_kelamin: JenisKelamin;
  }>(
    `SELECT id, nama, kategori_id, juara_rank, umur, jenis_kelamin
     FROM pendaftar
     WHERE lomba_id = $1 AND juara_rank IS NOT NULL
     ORDER BY kategori_id, juara_rank`,
    lombaId
  );
  const grouped: Record<string, JuaraSlim[]> = {};
  for (const r of rows) {
    if (!grouped[r.kategori_id]) grouped[r.kategori_id] = [];
    grouped[r.kategori_id].push({
      pendaftarId: r.id,
      nama: r.nama,
      kategoriId: r.kategori_id,
      juaraRank: r.juara_rank as 1 | 2 | 3,
      umur: r.umur,
      jenisKelamin: r.jenis_kelamin,
    });
  }
  return grouped;
}

export async function countJuaraByKategori(
  lombaId: number,
  kategoriId: string
): Promise<Record<1 | 2 | 3, number>> {
  const rows = await all<{ juara_rank: number; c: number }>(
    `SELECT juara_rank, COUNT(*) as c
     FROM pendaftar
     WHERE lomba_id = $1 AND kategori_id = $2 AND juara_rank IS NOT NULL
     GROUP BY juara_rank`,
    lombaId,
    kategoriId
  );
  const out: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };
  for (const r of rows) {
    if (r.juara_rank === 1 || r.juara_rank === 2 || r.juara_rank === 3) {
      out[r.juara_rank] = Number(r.c);
    }
  }
  return out;
}

// Batched juara summary — single query for ALL (lomba, kategori) pairs.
// Replaces the per-lomba loop in /api/admin/lomba that called
// countJuaraByKategori 3-4 times per lomba (N×3 sequential queries).
//
// Caller passes the lomba list so we can use their `kategoriEligible` to
// determine `allReady` without refetching each lomba.
//
// Returns: { [lombaId]: { totalJuara: number; allReady: boolean } }
export async function getJuaraSummaryBatch(
  lombaList: Array<{ id: number; kategoriEligible?: string[] | null }>
): Promise<Record<number, { totalJuara: number; allReady: boolean }>> {
  const summary: Record<number, { totalJuara: number; allReady: boolean }> = {};
  if (lombaList.length === 0) return summary;
  for (const l of lombaList) {
    summary[l.id] = { totalJuara: 0, allReady: true };
  }

  // One query scoped to the requested lomba IDs, GROUP BY (lomba_id, kategori_id, juara_rank).
  const lombaIds = lombaList.map((l) => l.id);
  const rows = await all<{ lomba_id: number; kategori_id: string; juara_rank: number; c: number }>(
    `SELECT lomba_id, kategori_id, juara_rank, COUNT(*) as c
     FROM pendaftar
     WHERE lomba_id = ANY($1) AND juara_rank IS NOT NULL
     GROUP BY lomba_id, kategori_id, juara_rank`,
    lombaIds
  );

  // Build (lombaId, kategoriId) → { ju1, ju2, ju3 } pivot
  const pivot = new Map<string, { ju1: number; ju2: number; ju3: number }>();
  for (const r of rows) {
    const entry = summary[Number(r.lomba_id)];
    if (!entry) continue;
    const key = `${r.lomba_id}|${r.kategori_id}`;
    let cell = pivot.get(key);
    if (!cell) {
      cell = { ju1: 0, ju2: 0, ju3: 0 };
      pivot.set(key, cell);
    }
    const rank = Number(r.juara_rank);
    if (rank === 1) cell.ju1 = Number(r.c);
    else if (rank === 2) cell.ju2 = Number(r.c);
    else if (rank === 3) cell.ju3 = Number(r.c);
    entry.totalJuara += Number(r.c);
  }

  // allReady = every eligible kategori has at least 1 ju1 AND 1 ju2
  for (const l of lombaList) {
    const eligible = Array.isArray(l.kategoriEligible) ? l.kategoriEligible : [];
    if (eligible.length === 0) {
      // No eligible kategori — vacuously "ready" (no winners expected)
      continue;
    }
    for (const katId of eligible) {
      const cell = pivot.get(`${l.id}|${katId}`);
      if (!cell || cell.ju1 < 1 || cell.ju2 < 1) {
        summary[l.id].allReady = false;
        break;
      }
    }
  }

  return summary;
}

// =================== Finalist / Semi-Finalist (stage system v4) ===================
// Scoped strictly to (lombaId, pendaftarId, status='disetujui') on non-selesai lomba,
// and cascade-clears downstream stage columns when demoting/resetting a participant.
export async function setFinalist(
  lombaId: number,
  pendaftarId: number,
  status: 0 | 1 | null
): Promise<boolean> {
  return await tx(async (q) => {
    const lombaRow = await q.one<{ status: string }>(
      "SELECT status FROM lomba WHERE id = $1 FOR UPDATE",
      lombaId
    );
    if (!lombaRow || lombaRow.status === "selesai") return false;

    const sql =
      status === 1
        ? `UPDATE pendaftar
           SET is_finalist = $1, updated_at = EXTRACT(EPOCH FROM NOW())::bigint
           WHERE id = $2 AND lomba_id = $3 AND status = 'disetujui'`
        : `UPDATE pendaftar
           SET is_finalist = $1,
               is_semi_finalist = NULL,
               juara_rank = NULL,
               updated_at = EXTRACT(EPOCH FROM NOW())::bigint
           WHERE id = $2 AND lomba_id = $3 AND status = 'disetujui'`;
    const res = await q.run(sql, status, pendaftarId, lombaId);
    return res.changes > 0;
  });
}

export async function setSemiFinalist(
  lombaId: number,
  pendaftarId: number,
  status: 0 | 1 | null
): Promise<boolean> {
  return await tx(async (q) => {
    const lombaRow = await q.one<{ status: string }>(
      "SELECT status FROM lomba WHERE id = $1 FOR UPDATE",
      lombaId
    );
    if (!lombaRow || lombaRow.status === "selesai") return false;

    const sql =
      status === 1
        ? `UPDATE pendaftar
           SET is_semi_finalist = $1, updated_at = EXTRACT(EPOCH FROM NOW())::bigint
           WHERE id = $2 AND lomba_id = $3 AND status = 'disetujui' AND is_finalist = 1`
        : `UPDATE pendaftar
           SET is_semi_finalist = $1,
               juara_rank = NULL,
               updated_at = EXTRACT(EPOCH FROM NOW())::bigint
           WHERE id = $2 AND lomba_id = $3 AND status = 'disetujui' AND is_finalist = 1`;
    const res = await q.run(sql, status, pendaftarId, lombaId);
    return res.changes > 0;
  });
}

type SemiFinalKategoriStatus = {
  lolos: number;
  gugur: number;
  pending: number;
  total: number;
  readyToTutup: boolean;
};

export async function getSemiFinalStatusByKategori(
  lombaId: number,
  kategoriId: string
): Promise<SemiFinalKategoriStatus> {
  const rows = await all<{ c: number; s: number | null }>(
    `SELECT is_semi_finalist as s, COUNT(*) as c
     FROM pendaftar
     WHERE lomba_id = $1 AND kategori_id = $2 AND status = 'disetujui'
       AND is_finalist = 1
     GROUP BY is_semi_finalist`,
    lombaId,
    kategoriId
  );
  let lolos = 0, gugur = 0, pending = 0;
  for (const r of rows) {
    if (r.s === 1) lolos = Number(r.c);
    else if (r.s === 0) gugur = Number(r.c);
    else pending = Number(r.c);
  }
  const total = lolos + gugur + pending;
  return { lolos, gugur, pending, total, readyToTutup: total > 0 && pending === 0 };
}

type KualifikasiKategoriStatus = {
  lolos: number;
  gugur: number;
  pending: number;
  total: number;
  readyToTutup: boolean;
};

export async function getKualifikasiStatusByKategori(
  lombaId: number,
  kategoriId: string
): Promise<KualifikasiKategoriStatus> {
  const rows = await all<{ c: number; s: number | null }>(
    `SELECT is_finalist as s, COUNT(*) as c
     FROM pendaftar
     WHERE lomba_id = $1 AND kategori_id = $2 AND status = 'disetujui'
     GROUP BY is_finalist`,
    lombaId,
    kategoriId
  );
  let lolos = 0, gugur = 0, pending = 0;
  for (const r of rows) {
    if (r.s === 1) lolos = Number(r.c);
    else if (r.s === 0) gugur = Number(r.c);
    else pending = Number(r.c);
  }
  const total = lolos + gugur + pending;
  return { lolos, gugur, pending, total, readyToTutup: total > 0 && pending === 0 };
}
