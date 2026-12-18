"use client";

import Image from "next/image";
import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  AMOUNT_STEP,
  DEFAULT_AMOUNT,
  DEFAULT_DAYS,
  MAX_AMOUNT,
  MAX_DAYS,
  MIN_AMOUNT,
  MIN_DAYS,
  computeBreakdown,
} from "@/lib/calc";
import {
  buildManualReviewWhatsAppUrl,
  digitsOnly,
  formatCop,
  formatCopThousandsInput,
  isSafeWhatsAppUrl,
  MIN_BALANCE_COP,
  parseCopAmount,
} from "@/lib/money";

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

type Step = "landing" | "form" | "verify" | "received";

type ApiResult = {
  ok: boolean;
  message: string;
  status?: string;
  whatsappUrl?: string;
};

const CUPO_TRUST =
  "Esta verificación no solicita dinero ni transferencias. Solo confirma que tu cuenta está activa y presenta movimientos.";

const CAPTURE_RULES = [
  "Usa Captura / Screenshot de la app (no fotografíes el celular).",
  "Sin editar, recortar con montajes ni agregar texto.",
  "Que se vean la marca del banco y el saldo (inicio / cuenta).",
  `Saldo en captura ≥ ${formatCop(MIN_BALANCE_COP)} y no menor al declarado.`,
] as const;

export function CreditoYaApp() {
  const [step, setStep] = useState<Step>("landing");
  const [amount, setAmount] = useState(DEFAULT_AMOUNT);
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [bank, setBank] = useState("Bancolombia");
  const [declared, setDeclared] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ApiResult | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null);
  const [manualWaBusy, setManualWaBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const breakdown = useMemo(
    () => computeBreakdown(amount, days),
    [amount, days],
  );

  const showManualWhatsApp =
    !!result &&
    !result.ok &&
    (result.status === "unreadable" || !result.status) &&
    !!fileName;

  function goForm() {
    setStep("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function onFileChange(file: File | undefined) {
    setResult(null);
    if (!file) {
      setFileName("");
      setPreview(null);
      return;
    }
    setFileName(file.name);
    setPreview(URL.createObjectURL(file));
  }

  function onFormSubmit(event: FormEvent) {
    event.preventDefault();
    setResult(null);
    setStep("verify");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function sendCaptureToWhatsApp() {
    const file = fileRef.current?.files?.[0];
    if (!file) return;

    const declaredPesos = parseCopAmount(declared);
    const manualUrl = buildManualReviewWhatsAppUrl({
      bank,
      name: firstName,
      lastName,
      documentId,
      phone,
      email,
      amount,
      days,
      total: breakdown.total,
      declared: declaredPesos ?? undefined,
      declaredLabel:
        declaredPesos != null ? formatCop(declaredPesos) : declared || undefined,
    });
    if (!isSafeWhatsAppUrl(manualUrl)) return;

    setManualWaBusy(true);
    try {
      const payload = {
        files: [file],
        title: "Captura Credito Ya",
        text: "Captura de saldo para revisión manual — Credito Ya",
      };
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare(payload)
      ) {
        try {
          await navigator.share(payload);
          return;
        } catch (err) {
          if (err instanceof Error && err.name === "AbortError") return;
          // Fall through to wa.me if share is unavailable or fails.
        }
      }
      window.open(manualUrl, "_blank", "noopener,noreferrer");
    } finally {
      setManualWaBusy(false);
    }
  }

  async function onVerify(event: FormEvent) {
    event.preventDefault();
    setResult(null);
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setResult({
        ok: false,
        message:
          "Sube una captura del saldo. Luego, si hace falta, corrige el saldo.",
      });
      return;
    }

    setLoading(true);
    try {
      // Screenshot + datos para el panel; WhatsApp solo recibe un resumen seguro.
      const body = new FormData();
      body.set("bank", bank);
      body.set("declared", digitsOnly(declared));
      body.set("name", firstName);
      body.set("lastName", lastName);
      body.set("phone", phone);
      body.set("documentId", documentId);
      body.set("email", email);
      body.set("amount", String(amount));
      body.set("days", String(days));
      body.set("total", String(breakdown.total));
      body.set("screenshot", file);

      const response = await fetch("/api/verify", {
        method: "POST",
        body,
      });
      const raw = await response.text();
      let data: ApiResult;
      try {
        data = JSON.parse(raw) as ApiResult;
      } catch {
        setResult({
          ok: false,
          message:
            "No pudimos completar la verificación. Corrige el saldo e inténtalo de nuevo.",
        });
        return;
      }
      setResult(data);
      const safeWa =
        data.ok && data.whatsappUrl && isSafeWhatsAppUrl(data.whatsappUrl)
          ? data.whatsappUrl
          : null;
      if (data.ok && safeWa) {
        setWhatsappUrl(safeWa);
        setStep("received");
        window.setTimeout(() => {
          window.location.assign(safeWa);
        }, 1800);
      } else if (data.ok && !safeWa) {
        setResult({
          ok: false,
          message:
            "Saldo verificado, pero el enlace de WhatsApp no es válido. Inténtalo de nuevo.",
        });
      }
    } catch {
      setResult({
        ok: false,
        message:
          "No pudimos leer la captura. Usa JPG/PNG claros o corrige el saldo e inténtalo de nuevo.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="cy-page">
      <header className="cy-header">
        <Image
          src="/credito-ya-logo.png"
          alt="CREDITO YA"
          width={220}
          height={54}
          priority
          unoptimized
          className="cy-logo"
        />
        <nav className="cy-nav" aria-label="Principal">
          <button type="button" onClick={() => setStep("landing")}>
            Solicitar
          </button>
          <a href="#como-funciona">Cómo funciona</a>
        </nav>
      </header>
      {step !== "landing" ? (
        <div className="cy-cupo-banner">
          <p>
            Entre más saldo tengas en tu cuenta,{" "}
            <span>más cupo puedes tener.</span>
          </p>
          <p className="cy-cupo-trust">{CUPO_TRUST}</p>
        </div>
      ) : null}

      {step === "landing" ? (
        <>
          <section className="cy-hero">
            <div className="cy-hero-copy">
              <p className="cy-eyebrow">Crédito digital · Colombia</p>
              <h1>
                Tu préstamo <span>seguro y rápido</span> en línea
              </h1>
              <div className="cy-cupo-block">
                <p className="cy-cupo-statement">
                  Entre más saldo tengas en tu cuenta,{" "}
                  <span>más cupo puedes tener.</span>
                </p>
                <p className="cy-cupo-trust">{CUPO_TRUST}</p>
              </div>
              <p className="cy-lead">
                Define el monto y el plazo, completa tus datos y envía tu
                solicitud. Evaluación ágil, 100% digital.
              </p>
              <div className="cy-pills">
                <span>Evaluación ágil</span>
                <span>100% digital</span>
                <span className="dark">Valores en COP</span>
              </div>
              <button type="button" className="cy-outline-cta" onClick={goForm}>
                Solicita hoy. Respuesta rápida.
              </button>
            </div>

            <div className="cy-calc" id="solicitar">
              <div className="cy-calc-main">
                <h2>Solicita tu crédito</h2>
                <p className="cy-calc-sub">
                  Define el monto y el plazo de tu solicitud.
                </p>

                <label className="cy-slider">
                  <div className="cy-slider-top">
                    <span>Monto del crédito</span>
                    <strong>{formatCop(amount)}</strong>
                  </div>
                  <input
                    type="range"
                    min={MIN_AMOUNT}
                    max={MAX_AMOUNT}
                    step={AMOUNT_STEP}
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                  />
                  <div className="cy-range-labels">
                    <span>{formatCop(MIN_AMOUNT)}</span>
                    <span>{formatCop(MAX_AMOUNT)}</span>
                  </div>
                </label>

                <label className="cy-slider">
                  <div className="cy-slider-top">
                    <span>Plazo de pago</span>
                    <strong>{days} días</strong>
                  </div>
                  <input
                    type="range"
                    min={MIN_DAYS}
                    max={MAX_DAYS}
                    step={1}
                    value={days}
                    onChange={(e) => setDays(Number(e.target.value))}
                  />
                  <div className="cy-range-labels">
                    <span>{MIN_DAYS} días</span>
                    <span>{MAX_DAYS} días</span>
                  </div>
                </label>

                <div className="cy-total-line">
                  <span>Total a pagar</span>
                  <strong>{formatCop(breakdown.total)}</strong>
                </div>
                <p className="cy-total-note">Incluye costos del crédito</p>

                <button type="button" className="cy-cta" onClick={goForm}>
                  Solicitar mi crédito
                </button>
                <p className="cy-calc-foot">Proceso 100% digital · Colombia</p>
              </div>

              <aside className="cy-breakdown">
                <div className="cy-breakdown-head">
                  <h3>Desglose de costos</h3>
                  <span>COP</span>
                </div>
                <p className="cy-break-label">Costos fijos</p>
                <div className="cy-break-row">
                  <span>Monto solicitado</span>
                  <strong>{formatCop(breakdown.amount)}</strong>
                </div>
                <div className="cy-break-row">
                  <span>Interés corriente</span>
                  <strong>{formatCop(breakdown.interest)}</strong>
                </div>
                <p className="cy-break-label">Costos opcionales</p>
                <div className="cy-break-row">
                  <span>Aval</span>
                  <strong>{formatCop(breakdown.aval)}</strong>
                </div>
                <div className="cy-break-row">
                  <span>Firma electrónica</span>
                  <strong>{formatCop(breakdown.firma)}</strong>
                </div>
                <div className="cy-break-total">
                  <span>Total a pagar</span>
                  <strong>{formatCop(breakdown.total)}</strong>
                </div>
              </aside>
            </div>
          </section>

          <section className="cy-how" id="como-funciona">
            <h2>Cómo funciona</h2>
            <p className="cy-how-lead">
              Tres pasos simples para solicitar tu crédito digital con Credito
              Ya.
            </p>
            <div className="cy-steps">
              <article>
                <span>1</span>
                <h3>Define monto y plazo</h3>
                <p>Elige cuánto necesitas y en cuántos días quieres pagar.</p>
              </article>
              <article>
                <span>2</span>
                <h3>Completa tus datos</h3>
                <p>
                  Ingresa tu información personal y la cuenta para el
                  desembolso.
                </p>
              </article>
              <article>
                <span>3</span>
                <h3>Verifica y continúa</h3>
                <p>
                  Sube una captura auténtica del saldo (≥{" "}
                  {formatCop(MIN_BALANCE_COP)}). Si cumple, te conectamos por
                  WhatsApp para el desembolso.
                </p>
              </article>
            </div>
          </section>
        </>
      ) : null}

      {step === "form" ? (
        <section className="cy-panel">
          <button
            type="button"
            className="cy-back"
            onClick={() => setStep("landing")}
          >
            ← Volver al calculador
          </button>
          <p className="cy-step-tag">Paso 2 de 3</p>
          <h1>Completa tu solicitud</h1>
          <p className="cy-lead">
            Completa la información personal y bancaria para continuar.
          </p>

          <div className="cy-summary">
            <div>
              <span>Monto solicitado</span>
              <strong>{formatCop(amount)}</strong>
            </div>
            <div>
              <span>Plazo</span>
              <strong>{days} días</strong>
            </div>
            <div>
              <span>Total a pagar</span>
              <strong>{formatCop(breakdown.total)}</strong>
            </div>
          </div>

          <form className="cy-form" onSubmit={onFormSubmit}>
            <div className="cy-grid">
              <label>
                <span>Nombres</span>
                <input
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
              </label>
              <label>
                <span>Apellidos</span>
                <input
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
              </label>
              <label>
                <span>Cédula</span>
                <input
                  required
                  inputMode="numeric"
                  value={documentId}
                  onChange={(e) => setDocumentId(e.target.value)}
                />
              </label>
              <label>
                <span>Celular</span>
                <input
                  required
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </label>
              <label className="full">
                <span>Correo electrónico (opcional)</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label className="full">
                <span>Banco donde quieres recibir el crédito</span>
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
              <label className="full">
                <span>
                  Saldo del banco (mínimo {formatCop(MIN_BALANCE_COP)})
                </span>
                <input
                  required
                  inputMode="numeric"
                  placeholder="50.000"
                  value={declared}
                  onChange={(e) =>
                    setDeclared(formatCopThousandsInput(e.target.value))
                  }
                />
                <small>
                  Debes tener mínimo {formatCop(MIN_BALANCE_COP)} en una cuenta
                  activa para el desembolso.
                </small>
                <small className="cy-saldo-tip">
                  Entre más saldo tengas en tu cuenta,{" "}
                  <span>más cupo puedes tener.</span>
                </small>
                <small className="cy-cupo-trust">{CUPO_TRUST}</small>
              </label>
            </div>
            <p className="cy-privacy">
              Guardamos tu solicitud en el panel interno de Credito Ya. Por
              WhatsApp solo va un resumen (nombre, banco, monto y saldo), sin
              cédula ni correo en el enlace. No vendemos tus datos.
            </p>
            <button type="submit" className="cy-cta">
              Continuar a verificación
            </button>
          </form>
        </section>
      ) : null}

      {step === "verify" ? (
        <section className="cy-panel">
          <button
            type="button"
            className="cy-back"
            onClick={() => setStep("form")}
          >
            ← Volver al formulario
          </button>
          <p className="cy-step-tag">Paso 3 de 3</p>
          <h1>Verifica tu saldo</h1>
          <p className="cy-lead">
            Sube una captura auténtica de tu app bancaria. Si el saldo leído es
            ≥ {formatCop(MIN_BALANCE_COP)} y no es menor al declarado, te
            conectamos por WhatsApp para el desembolso. Si la captura muestra
            más saldo, usamos ese valor.
          </p>
          <ul className="cy-capture-rules">
            {CAPTURE_RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
          <form className="cy-form" onSubmit={onVerify}>
            <label className="full">
              <span>Saldo declarado</span>
              <input
                required
                inputMode="numeric"
                placeholder="50.000"
                value={declared}
                onChange={(e) => {
                  setDeclared(formatCopThousandsInput(e.target.value));
                  setResult(null);
                }}
              />
              <small className="cy-saldo-tip">
                Entre más saldo tengas en tu cuenta,{" "}
                <span>más cupo puedes tener.</span>
              </small>
              <small className="cy-cupo-trust">{CUPO_TRUST}</small>
            </label>

            <div className="full">
              <span className="cy-field-label">Captura del saldo</span>
              <button
                type="button"
                className="cy-upload"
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
              {fileName ? <p className="cy-file">{fileName}</p> : null}
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview}
                  alt="Vista previa de la captura del saldo"
                  className="cy-preview"
                />
              ) : null}
              <small>
                Formatos: JPG, PNG o WEBP · máximo 2 MB · verificación en
                servidor
              </small>
            </div>

            <button type="submit" className="cy-cta" disabled={loading}>
              {loading ? "Verificando captura…" : "Verificar saldo"}
            </button>
          </form>

          {result && !result.ok ? (
            <div className="cy-alert" role="alert">
              <strong>No pudimos continuar</strong>
              <p>{result.message}</p>
              <p>
                {result.status === "not_authentic" ||
                result.status === "not_bank_screenshot"
                  ? "Sube una captura directa de tu app bancaria e inténtalo de nuevo."
                  : "Revisa el saldo declarado y vuelve a verificar con una captura clara."}
              </p>
              {showManualWhatsApp ? (
                <div className="cy-manual-wa">
                  <p>
                    Si la captura es clara y aun así no se lee, envíala a un
                    asesor por WhatsApp para revisión manual.
                  </p>
                  <button
                    type="button"
                    className="cy-cta cy-wa"
                    disabled={manualWaBusy}
                    onClick={() => void sendCaptureToWhatsApp()}
                  >
                    {manualWaBusy
                      ? "Abriendo WhatsApp…"
                      : "Enviar captura por WhatsApp"}
                  </button>
                  <small>
                    En el celular puedes adjuntar la imagen al compartir. En
                    computador se abre el chat: pega o adjunta la captura allí.
                  </small>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {step === "received" ? (
        <section className="cy-panel cy-received">
          <div className="cy-check" aria-hidden>
            ✓
          </div>
          <h1>Cupo preaprobado</h1>
          <p className="cy-lead">
            Saldo verificado. Un asesor de Credito Ya te atiende por WhatsApp
            para continuar el desembolso.
          </p>
          <div className="cy-ok-box">
            Tu captura fue validada. No envíes dinero ni claves: el siguiente
            paso es solo conversar con el asesor.
          </div>
          <div className="cy-summary">
            <div>
              <span>Monto solicitado</span>
              <strong>{formatCop(amount)}</strong>
            </div>
            <div className="full">
              <span>Estado</span>
              <strong className="ok">Verificado · continuar por WhatsApp</strong>
            </div>
          </div>
          {whatsappUrl ? (
            <a className="cy-cta cy-wa" href={whatsappUrl}>
              Continuar por WhatsApp
            </a>
          ) : null}
          <p className="cy-calc-foot">Abriendo WhatsApp…</p>
        </section>
      ) : null}

      <footer className="cy-footer">
        <span>Credito Ya · Colombia</span>
        <span className="cy-footer-sep" aria-hidden>
          ·
        </span>
        <a href="https://credito-ya-verifica.apps.grok.bot">
          credito-ya-verifica.apps.grok.bot
        </a>
      </footer>
    </div>
  );
}
