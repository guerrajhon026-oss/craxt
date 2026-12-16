"use client";

import Image from "next/image";
import { useRef, useState, type FormEvent } from "react";
import { formatCop, MIN_BALANCE_COP } from "@/lib/money";

const BANKS = [
  "Bancolombia",
  "Nequi",
  "Davivienda",
  "BBVA",
  "Banco de Bogotá",
  "Banco Popular",
  "Scotiabank Colpatria",
  "Bancolombia A la mano",
  "Daviplata",
  "Otro",
] as const;

type ApiResult = {
  ok: boolean;
  status?: string;
  message: string;
  whatsappUrl?: string;
  declared?: number | null;
  read?: number | null;
};

export function VerifyForm() {
  const [bank, setBank] = useState("Bancolombia");
  const [declared, setDeclared] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ApiResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function onFileChange(file: File | undefined) {
    setResult(null);
    if (!file) {
      setFileName("");
      setPreview(null);
      return;
    }
    setFileName(file.name);
    const url = URL.createObjectURL(file);
    setPreview(url);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(null);

    const file = fileRef.current?.files?.[0];
    if (!file) {
      setResult({
        ok: false,
        status: "unreadable",
        message:
          "Sube una captura del saldo. Luego, si hace falta, corrige el saldo.",
      });
      return;
    }

    const body = new FormData();
    body.set("bank", bank);
    body.set("declared", declared);
    body.set("name", name);
    body.set("phone", phone);
    body.set("capture", file);

    setLoading(true);
    try {
      const response = await fetch("/api/verify", {
        method: "POST",
        body,
      });
      const data = (await response.json()) as ApiResult;
      setResult(data);

      if (data.ok && data.whatsappUrl) {
        window.setTimeout(() => {
          window.location.href = data.whatsappUrl!;
        }, 1600);
      }
    } catch {
      setResult({
        ok: false,
        status: "unreadable",
        message:
          "No pudimos verificar ahora. Por favor corrige el saldo e inténtalo de nuevo.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="verify-shell">
      <header className="verify-brand">
        <Image
          src="/logo-credito-ya.png"
          alt="Credito Ya"
          width={320}
          height={120}
          priority
          className="verify-logo"
        />
        <p className="verify-tagline">Verificación de saldo para desembolso</p>
      </header>

      <form className="verify-form" onSubmit={onSubmit}>
        <h1>Verifica tu saldo</h1>
        <p className="verify-lead">
          Declara tu saldo, sube la captura de tu cuenta y te confirmamos si
          puedes continuar.
        </p>

        <label className="field">
          <span>Banco</span>
          <select
            value={bank}
            onChange={(e) => setBank(e.target.value)}
            required
          >
            {BANKS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Saldo del banco (mínimo {formatCop(MIN_BALANCE_COP)})</span>
          <input
            type="text"
            inputMode="numeric"
            placeholder="$ 100.000"
            value={declared}
            onChange={(e) => {
              setDeclared(e.target.value);
              setResult(null);
            }}
            required
          />
        </label>

        <p className="hint">
          Debes tener mínimo {formatCop(MIN_BALANCE_COP)} en una cuenta activa
          para el desembolso.
        </p>

        <label className="field">
          <span>Nombre (opcional)</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tu nombre"
            autoComplete="name"
          />
        </label>

        <label className="field">
          <span>Celular (opcional)</span>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="300 000 0000"
            autoComplete="tel"
          />
        </label>

        <div className="field">
          <span>Captura del saldo</span>
          <button
            type="button"
            className="upload-btn"
            onClick={() => fileRef.current?.click()}
          >
            {fileName ? "Cambiar captura" : "Subir captura"}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            onChange={(e) => onFileChange(e.target.files?.[0])}
          />
          {fileName ? <p className="file-name">{fileName}</p> : null}
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Vista previa de captura" className="preview" />
          ) : null}
        </div>

        <button type="submit" className="cta" disabled={loading}>
          {loading ? "Verificando…" : "Verificar saldo"}
        </button>
      </form>

      {result ? (
        <div
          className={`result ${result.ok ? "result-ok" : "result-alert"}`}
          role="alert"
        >
          <strong>{result.ok ? "Listo" : "Atención"}</strong>
          <p>{result.message}</p>
          {result.ok ? (
            <p className="result-follow">
              Abriendo WhatsApp para seguir con el proceso de desembolso…
            </p>
          ) : (
            <p className="result-follow">
              Corrige el saldo y vuelve a verificar con una captura clara.
            </p>
          )}
          {result.ok && result.whatsappUrl ? (
            <a className="wa-link" href={result.whatsappUrl}>
              Ir a WhatsApp ahora
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
