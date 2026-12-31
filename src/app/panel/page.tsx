import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Panel · Credito Ya",
  robots: { index: false, follow: false },
};

export default function PanelPage() {
  return (
    <div className="cy-page cy-panel-page">
      <header className="cy-header">
        <div>
          <p className="cy-eyebrow">Credito Ya · interno</p>
          <h1 className="cy-panel-title">Panel de verificaciones</h1>
        </div>
        <nav className="cy-nav" aria-label="Panel">
          <Link href="/">Ir al sitio</Link>
        </nav>
      </header>
      <section className="cy-panel cy-admin-login">
        <h2>Próximamente</h2>
        <p className="cy-lead">
          Por ahora las solicitudes terminan en crédito rechazado en el sitio.
          El panel interno lo activamos en una siguiente versión.
        </p>
      </section>
    </div>
  );
}
