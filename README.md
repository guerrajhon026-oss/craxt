# Credito Ya — Solicitud de crédito

Sitio de solicitud de crédito digital para **Credito Ya** (Colombia).

**Live:** https://credito-ya-verifica.apps.grok.bot

## Reglas de negocio

| Regla | Valor |
| --- | --- |
| Saldo declarado | El formulario lo pide; no hay mínimo |
| Resultado | En el mismo sitio: crédito rechazado |

El flujo termina en la página: landing, formulario y pantalla de crédito rechazado. El saldo declarado no tiene mínimo: un valor bajo, incluido 0, también avanza.

## Desarrollo

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).
