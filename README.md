# Credito Ya — Verifica saldo

Sitio de solicitud y verificación de saldo para **Credito Ya** (Colombia).

**Live:** https://credito-ya-verifica.apps.grok.bot

## Reglas de negocio

| Regla | Valor |
| --- | --- |
| Saldo mínimo en captura | **$50.000 COP** |
| Captura vs declarado | La captura debe ser **≥** al saldo declarado (puede ser mayor) |
| Canal de continuación | WhatsApp **+57 323 894 6374** |
| Captura aceptada | Screenshot directo de la app bancaria (JPG/PNG/WEBP, máx. 2 MB) |
| WhatsApp | **Solo** si la captura verifica saldo ≥ $50.000 (y ≥ declarado) |

Si la captura no se lee, es menor al mínimo, es menor al declarado, no parece de una app bancaria, o parece editada / foto de pantalla → se muestra alerta y **no** se abre WhatsApp.

## Seguridad

- El OCR corre **solo en el servidor** (no se confía en texto OCR del cliente).
- `/api/verify` solo recibe banco, saldo declarado y captura (sin cédula/teléfono/correo).
- Se valida el tipo de imagen por MIME y magic bytes.
- Se rechazan exportaciones de editores y re-fotos de pantalla (heurísticas).
- Límite duro de bytes del body (con o sin Content-Length), rate limit, concurrencia y timeout de OCR.

## Panel interno

- URL: `/panel` (ej. https://credito-ya-verifica.apps.grok.bot/panel)
- Protegido con contraseña `ADMIN_PASSWORD` (App Secrets).
- Guarda la solicitud completa (nombre, cédula, celular, correo, monto, plazos, saldos, resultado).
- WhatsApp solo lleva: nombre, banco, monto pedido, saldo en captura y referencia (sin cédula/correo en el link).
- En local (sin publish) la contraseña de desarrollo es `credito-ya`.

## Desarrollo

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).
