# Credito Ya — Solicitud de crédito

Sitio de solicitud de crédito digital para **Credito Ya** (Colombia).

**Live:** https://credito-ya-verifica.apps.grok.bot

## Reglas de negocio

| Regla | Valor |
| --- | --- |
| Saldo mínimo declarado | **$50.000 COP** |
| Confirmación | En el mismo sitio, después de enviar el formulario |

El flujo termina en la página: landing, formulario y confirmación de solicitud recibida. Si el saldo declarado es menor a $50.000, el formulario se bloquea y no avanza.

## Desarrollo

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).
