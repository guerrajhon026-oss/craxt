"use client";

import Image from "next/image";
import { useMemo, useState, type FormEvent } from "react";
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
  buildWhatsAppUrl,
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

type Step = "landing" | "form" | "received";

const CUPO_TRUST =
  "No solicitamos dinero ni transferencias para enviar tu solicitud.";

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
  const [formError, setFormError] = useState<string | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null);

  const breakdown = useMemo(
    () => computeBreakdown(amount, days),
    [amount, days],
  );

  function goForm() {
    setStep("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function onFormSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const declaredPesos = parseCopAmount(declared);
    if (declaredPesos == null) {
      setFormError("Escribe el saldo de tu cuenta en pesos.");
      return;
    }
    if (declaredPesos < MIN_BALANCE_COP) {
      setFormError(
        `El saldo mínimo para continuar es ${formatCop(MIN_BALANCE_COP)}.`,
      );
      return;
    }
    const url = buildWhatsAppUrl({
      bank,
      name: firstName,
      lastName,
      documentId,
      phone,
      email: email || undefined,
      amount,
      days,
      total: breakdown.total,
      declared: declaredPesos,
    });
    if (!isSafeWhatsAppUrl(url)) {
      setFormError("No pudimos abrir WhatsApp. Inténtalo de nuevo.");
      return;
    }
    setWhatsappUrl(url);
    setStep("received");
    window.scrollTo({ top: 0, behavior: "smooth" });
    window.setTimeout(() => {
      window.location.assign(url);
    }, 1800);
  }

  return (
    <div className="cy-page">
      <header className="cy-header">
        <Image
          src="/credito-ya-logo.png"
          alt="CREDITO YA"
          width={280}
          height={83}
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
                Define el monto y el plazo, completa tus datos y continúa por
                WhatsApp. Evaluación ágil, 100% digital.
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
                <h3>Continúa por WhatsApp</h3>
                <p>
                  Envía tu solicitud y un asesor te atiende por WhatsApp para el
                  desembolso.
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
          <p className="cy-step-tag">Paso 2 de 2</p>
          <h1>Completa tu solicitud</h1>
          <p className="cy-lead">
            Completa la información personal y bancaria para continuar por
            WhatsApp.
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
              Al continuar, tu solicitud se envía por WhatsApp a Credito Ya con
              tus datos para el desembolso. No vendemos tus datos.
            </p>
            {formError ? (
              <p className="cy-alert" role="alert">
                {formError}
              </p>
            ) : null}
            <button type="submit" className="cy-cta">
              Continuar por WhatsApp
            </button>
          </form>
        </section>
      ) : null}

      {step === "received" ? (
        <section className="cy-panel cy-received">
          <div className="cy-check" aria-hidden>
            ✓
          </div>
          <h1>Solicitud lista</h1>
          <p className="cy-lead">
            Un asesor de Credito Ya te atiende por WhatsApp para continuar el
            desembolso.
          </p>
          <div className="cy-ok-box">
            No envíes dinero ni claves: el siguiente paso es solo conversar con
            el asesor.
          </div>
          <div className="cy-summary">
            <div>
              <span>Monto solicitado</span>
              <strong>{formatCop(amount)}</strong>
            </div>
            <div className="full">
              <span>Estado</span>
              <strong className="ok">Continuar por WhatsApp</strong>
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
