"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { formatCop } from "@/lib/money";

export type PanelRow = {
  id: string;
  createdAt: string;
  ok: boolean;
  status: string;
  bank: string | null;
  declared: number | null;
  readAmount: number | null;
  message: string | null;
  refCode: string | null;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  documentId: string | null;
  email: string | null;
  amount: number | null;
  days: number | null;
  total: number | null;
};

type Props = {
  authed: boolean;
  needsSecret: boolean;
  stats: { total: number; ok: number; fail: number };
  rows: PanelRow[];
};

function statusLabel(status: string): string {
  switch (status) {
    case "verified":
      return "Verificado";
    case "below_minimum":
      return "Bajo mínimo";
    case "mismatch":
      return "Menor al declarado";
    case "unreadable":
      return "No legible";
    case "not_bank_screenshot":
      return "No es captura bancaria";
    case "not_authentic":
      return "No auténtica";
    case "rate_limited":
      return "Límite de intentos";
    default:
      return status;
  }
}

function fullName(row: PanelRow): string {
  return [row.firstName, row.lastName].filter(Boolean).join(" ") || "—";
}

export function AdminPanel({ authed, needsSecret, stats, rows }: Props) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onLogin(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/panel/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setError(data.message || "No se pudo entrar.");
        return;
      }
      setPassword("");
      router.refresh();
    } catch {
      setError("Error de red. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function onLogout() {
    setBusy(true);
    try {
      await fetch("/api/panel/logout", { method: "POST" });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cy-page cy-panel-page">
      <header className="cy-header">
        <div>
          <p className="cy-eyebrow">Credito Ya · interno</p>
          <h1 className="cy-panel-title">Panel de verificaciones</h1>
        </div>
        <nav className="cy-nav" aria-label="Panel">
          <Link href="/">Ir al sitio</Link>
          {authed ? (
            <button type="button" onClick={() => void onLogout()} disabled={busy}>
              Salir
            </button>
          ) : null}
        </nav>
      </header>

      {!authed ? (
        <section className="cy-panel cy-admin-login">
          <h2>Acceso</h2>
          <p className="cy-lead">
            Solo para el equipo Credito Ya. Aquí ves qué capturas pasaron o
            fallaron, con los datos de la solicitud.
          </p>
          {needsSecret ? (
            <p className="cy-alert" role="status">
              Configura la contraseña <strong>ADMIN_PASSWORD</strong> en{" "}
              <a href="https://cursor.com/dashboard/apps/security/secrets">
                App Secrets
              </a>
              .
            </p>
          ) : (
            <form className="cy-form" onSubmit={onLogin}>
              <label className="full">
                <span>Contraseña del panel</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              {error ? (
                <p className="cy-alert" role="alert">
                  {error}
                </p>
              ) : null}
              <button type="submit" className="cy-cta" disabled={busy}>
                {busy ? "Entrando…" : "Entrar"}
              </button>
            </form>
          )}
        </section>
      ) : (
        <>
          <section className="cy-admin-stats" aria-label="Resumen">
            <div>
              <span>Total</span>
              <strong>{stats.total}</strong>
            </div>
            <div>
              <span>OK</span>
              <strong className="ok">{stats.ok}</strong>
            </div>
            <div>
              <span>Fallaron</span>
              <strong className="fail">{stats.fail}</strong>
            </div>
          </section>

          <section className="cy-panel cy-admin-table-wrap">
            <h2>Últimas verificaciones</h2>
            {rows.length === 0 ? (
              <p className="cy-lead">
                Aún no hay registros. Cuando alguien verifique un saldo en el
                sitio, aparece aquí.
              </p>
            ) : (
              <div className="cy-admin-table-scroll">
                <table className="cy-admin-table">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Resultado</th>
                      <th>Ref</th>
                      <th>Nombre</th>
                      <th>Cédula</th>
                      <th>Celular</th>
                      <th>Correo</th>
                      <th>Banco</th>
                      <th>Monto</th>
                      <th>Plazo</th>
                      <th>Declarado</th>
                      <th>Leído</th>
                      <th>Estado</th>
                      <th>Detalle</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id} className={row.ok ? "is-ok" : "is-fail"}>
                        <td>
                          {new Date(row.createdAt).toLocaleString("es-CO", {
                            timeZone: "America/Bogota",
                          })}
                        </td>
                        <td>{row.ok ? "OK" : "Fallo"}</td>
                        <td>{row.refCode || "—"}</td>
                        <td>{fullName(row)}</td>
                        <td>{row.documentId || "—"}</td>
                        <td>{row.phone || "—"}</td>
                        <td>{row.email || "—"}</td>
                        <td>{row.bank || "—"}</td>
                        <td>
                          {row.amount != null ? formatCop(row.amount) : "—"}
                        </td>
                        <td>{row.days != null ? `${row.days} d` : "—"}</td>
                        <td>
                          {row.declared != null ? formatCop(row.declared) : "—"}
                        </td>
                        <td>
                          {row.readAmount != null
                            ? formatCop(row.readAmount)
                            : "—"}
                        </td>
                        <td>{statusLabel(row.status)}</td>
                        <td className="cy-admin-msg">{row.message || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
