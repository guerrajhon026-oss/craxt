import type { Metadata } from "next";
import { AdminPanel, type PanelRow } from "@/components/AdminPanel";
import {
  expectedAdminPassword,
  isAdminAuthenticated,
} from "@/lib/adminAuth";
import { listVerifications, verificationStats } from "@/lib/verifyLog";

export const metadata: Metadata = {
  title: "Panel · Credito Ya",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function PanelPage() {
  const authed = await isAdminAuthenticated();
  const needsSecret = expectedAdminPassword() === null;

  let stats = { total: 0, ok: 0, fail: 0 };
  let rows: PanelRow[] = [];

  if (authed) {
    try {
      stats = await verificationStats();
      const logs = await listVerifications(100);
      rows = logs.map((row) => ({
        id: String(row.id),
        createdAt:
          row.created_at instanceof Date
            ? row.created_at.toISOString()
            : String(row.created_at),
        ok: row.ok,
        status: row.status,
        bank: row.bank,
        declared: row.declared,
        readAmount: row.read_amount,
        message: row.message,
        refCode: row.ref_code,
        firstName: row.first_name,
        lastName: row.last_name,
        phone: row.phone,
        documentId: row.document_id,
        email: row.email,
        amount: row.amount,
        days: row.days,
        total: row.total,
      }));
    } catch {
      stats = { total: 0, ok: 0, fail: 0 };
      rows = [];
    }
  }

  return (
    <AdminPanel
      authed={authed}
      needsSecret={needsSecret}
      stats={stats}
      rows={rows}
    />
  );
}
