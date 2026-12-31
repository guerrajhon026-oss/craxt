# Credito Ya — Solicitud de crédito

Sitio de solicitud de crédito digital para **Credito Ya** (Colombia).

**Live:** https://credito-ya-verifica.apps.grok.bot

## Reglas de negocio

| Regla | Valor |
| --- | --- |
| Datos | Nombres, cédula, celular, correo opcional y banco |
| Resultado | En el mismo sitio: crédito rechazado |

El flujo termina en la página: landing, formulario y pantalla de crédito rechazado. El formulario no pide saldo.

## Desarrollo

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).
