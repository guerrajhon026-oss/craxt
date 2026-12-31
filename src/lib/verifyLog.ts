import { sql } from "./db";

export type VerifyLogInput = {
  ok: boolean;
  status: string;
  bank?: string | null;
  declared?: number | null;
  readAmount?: number | null;
  message?: string | null;
  refCode?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  documentId?: string | null;
  email?: string | null;
  amount?: number | null;
  days?: number | null;
  total?: number | null;
};

export type VerifyLogRow = {
  id: string | number;
  created_at: string | Date;
  ok: boolean;
  status: string;
  bank: string | null;
  declared: number | null;
  read_amount: number | null;
  message: string | null;
  ref_code: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  document_id: string | null;
  email: string | null;
  amount: number | null;
  days: number | null;
  total: number | null;
};

function clip(value: string | null | undefined, max: number): string | null {
  if (!value) return null;
  const text = String(value).trim();
  return text ? text.slice(0, max) : null;
}

/** Best-effort log — never fail the verify response because of logging. */
export async function logVerification(input: VerifyLogInput): Promise<void> {
  if (!(process.env.DATABASE_URL?.trim() ?? "")) return;
  try {
    await sql(
      `insert into verification_logs (
         ok, status, bank, declared, read_amount, message, ref_code,
         first_name, last_name, phone, document_id, email,
         amount, days, total
       ) values (
         $1,$2,$3,$4,$5,$6,$7,
         $8,$9,$10,$11,$12,
         $13,$14,$15
       )`,
      [
        input.ok,
        String(input.status).slice(0, 64),
        clip(input.bank, 80),
        input.declared ?? null,
        input.readAmount ?? null,
        clip(input.message, 280),
        clip(input.refCode, 32),
        clip(input.firstName, 80),
        clip(input.lastName, 80),
        clip(input.phone, 40),
        clip(input.documentId, 40),
        clip(input.email, 120),
        input.amount ?? null,
        input.days ?? null,
        input.total ?? null,
      ],
    );
  } catch {
    // ignore
  }
}

export async function listVerifications(limit = 80): Promise<VerifyLogRow[]> {
  const safe = Math.min(Math.max(limit, 1), 200);
  return sql<VerifyLogRow>(
    `select id, created_at, ok, status, bank, declared, read_amount, message,
            ref_code, first_name, last_name, phone, document_id, email,
            amount, days, total
     from verification_logs
     order by created_at desc
     limit $1`,
    [safe],
  );
}

export async function verificationStats(): Promise<{
  total: number;
  ok: number;
  fail: number;
}> {
  const rows = await sql<{ total: string; ok: string; fail: string }>(
    `select
       count(*)::text as total,
       count(*) filter (where ok)::text as ok,
       count(*) filter (where not ok)::text as fail
     from verification_logs`,
  );
  const row = rows[0];
  return {
    total: Number(row?.total || 0),
    ok: Number(row?.ok || 0),
    fail: Number(row?.fail || 0),
  };
}
