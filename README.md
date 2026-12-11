# Oficina de bolsillo, para el autónomo

App web de gestión para autónomos: facturas, presupuestos, gastos, cobros e impuestos en un solo sitio.

## Qué hace

- **Portada** de bienvenida con el logo y lo que ofrece la app.
- **Pantalla completa**: se activa al entrar desde la portada y con el botón de la cabecera. Instalada en el móvil ("Añadir a pantalla de inicio") se abre sin barras del navegador.
- **Facturas y presupuestos**: varios tipos de IVA por concepto (21, 10, 4 y 0 %), retención de IRPF y menciones de exención (art. 20) o no sujeción (art. 7). Un presupuesto pasa a factura con un clic.
- **Facturas recurrentes**: se generan solas cada mes, trimestre, semestre o año.
- **Facturas rectificativas** (serie R) con su motivo.
- **Cobros**: estado de cada factura (pendiente, vencida, cobrada) y un mensaje de recordatorio de pago, amable o firme, listo para copiar.
- **Servicios guardados** para rellenar facturas en dos clics.
- **Gastos** con categoría, IVA soportado y ticket adjunto.
- **Impuestos**: estimación trimestral de los modelos 303 (IVA) y 130 (IRPF), con la cuota de autónomos como gasto, aviso de los plazos de Hacienda y resumen para copiar y mandar a la gestoría.
- **Resumen**: cuánto apartar este trimestre, ingresos y gastos por mes, beneficio, previsión de cierre del año y comparación con el año anterior.

Las cifras de impuestos son orientativas; hay que confirmarlas con la gestoría. La app todavía no genera registros Verifactu.

## Cómo funciona

Es una página estática: `index.html` (con todo el CSS y el JavaScript), `logo.jpg`, `icono.png` y `favicon.png`. No necesita servidor ni instalación.

Los datos se guardan en el navegador de cada usuario (`localStorage`). Cada persona que la abre ve sus propios datos, y la app arranca con datos de ejemplo que se pueden borrar con "Empezar de cero".

## Publicarla

Con GitHub Pages: *Settings → Pages → Deploy from a branch → `main` / root*. Queda en `https://rojhius.github.io/oficinadebolsillo/`.

También se puede subir la carpeta tal cual a cualquier hosting, o insertarla en otra web con un `<iframe>`.
