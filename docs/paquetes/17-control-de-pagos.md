# 17 · Control de pagos y cuadre

> **Propuesta, a la espera de aprobación.** La pidió el usuario el 31 de diciembre de 2026, al aplazar el cobro en la app ([paquete 16](16-cobro-en-la-app-y-banco.md)). No se programa hasta que la apruebe.

**Lo que pidió:** ver los pagos y marcarlos como pagados desde la app, lo que hoy se hace a mano en Excel, con la ventaja de que el censo, las inscripciones y las bajas ya están al día. Y un aviso cuando el dinero que hay no cuadre con lo que lleva apuntado tesorería.

**Objetivo:** que tesorería sepa quién ha pagado y si las cuentas cuadran sin llevar un Excel aparte.

**Depende de:** 13, 15 · **Módulo:** `tesoreria`, solo web del kraal; en la app la familia ve el pago como pagado, con su recibo.

**Lo que ya hay:** la cuota crea sola los pagos de cada persona y la baja los cierra. Pero un pago solo se puede dar por pagado si la familia envió un justificante.

## Parte 1 · Quién ha pagado

- **Una tabla como la del Excel:** una fila por persona y una columna por plazo, de una cuota, una actividad o un pedido. «Todo» enseña lo pedido, lo pagado y lo que queda. Se filtra por sección y por cómo va.
- **La lista se mantiene sola:** quien entra aparece, quien se va queda con lo que pagó y no se le pide más.
- **Marcar como pagado sin justificante**, a una persona o a varias a la vez: qué han pagado (un plazo o todo lo que queda), cómo (transferencia, en mano u otra forma), qué día y una nota que solo ve tesorería. Sale el recibo, igual que ahora, con su forma de pago.
- **Un justificante por revisar se responde primero.** A esa persona no se la marca a mano, y se dice.
- **Deshacer un error**, con motivo: el pago vuelve a estar pendiente y su recibo queda **anulado, sin borrarse**, para que la numeración no tenga huecos. Solo lo marcado a mano. Queda quién y cuándo.
- **Descargar para Excel** lo que se ve en la tabla: nombre, sección, importes y estados. Nada más. Queda auditado quién lo descargó.

## Parte 2 · Cuadrar cuentas

- Hay dos sitios con dinero: **banco** y **caja** (lo que se cobra en mano). La primera vez se escribe cuánto hay en cada uno.
- mikraal calcula lo que **debería haber**:

```
lo que había + pagos recibidos + otros ingresos − gastos − devoluciones
```

- Tesorería escribe **el saldo que ve en el banco** y lo que cuenta en la caja. Sin ese dato no se puede saber si hay descuadre: no hay con qué comparar.
- **Si no coincide**, dice cuánto falta o sobra y avisa también en Pagos. Si un solo pago explica la diferencia, lo señala, sin afirmar que sea ese.
- **Si coincide**, queda como punto de partida de la próxima vez.
- **Los gastos y otros ingresos se apuntan a mano**: concepto, importe, fecha y sitio. Sin ellos el banco nunca cuadraría. Se puede apuntar una sola línea por varios gastos. También «de la caja al banco».
- **Leer el saldo solo, más adelante:** el saldo es un dato que entra por un sitio, a mano o desde un proveedor con licencia que lea **únicamente el saldo**, sin movimientos ni nombres. Queda preparado y no se contrata nada.

## Reglas

- Solo quien lleva la tesorería, con el mismo permiso que los pagos.
- mikraal sigue sin tocar el dinero.
- Marcar varios a la vez es todo o nada: si uno ha cambiado mientras tanto, no se marca ninguno y se dice cuál.
- Un movimiento no se borra: se anula con motivo.

## Criterios de aceptación

- Marcar a dos personas el plazo 1 en mano deja dos pagos pagados, dos recibos y 130 € más en la caja.
- Repetir la petición no duplica pagos ni recibos.
- Una actividad pagada a mano figura como pagada en la inscripción.
- Deshacer deja el pago pendiente, el recibo anulado con su número y la caja con 65 € menos.
- Con un justificante por revisar, no se puede marcar a mano.
- Con 3.360 € calculados y 3.295 € en el banco, avisa de que faltan 65 €.
- Quien no lleva tesorería y quien es de otro grupo no ve ni cambia nada.

## Fuera

Pagar una parte de un plazo, presupuestos, facturas, categorías de gasto y conexión con el banco.
