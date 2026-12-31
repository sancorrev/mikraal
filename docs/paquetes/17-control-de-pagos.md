# 17 · Control de pagos, ingresos y gastos

> **Aprobado el 31 de diciembre de 2026.** Lo pidió el usuario al aplazar el cobro en la app ([paquete 16](16-cobro-en-la-app-y-banco.md)). La parte 2 iba a cuadrar las cuentas con el saldo del banco; pidió llevar los ingresos y gastos **sin saber lo que hay en el banco**, y así queda.

**Lo que pidió:** ver los pagos y marcarlos como pagados desde la app, lo que hoy se hace a mano en Excel, con la ventaja de que el censo, las inscripciones y las bajas ya están al día. Y llevar los ingresos y gastos sin tener que escribir nunca el saldo del banco.

**Objetivo:** que tesorería sepa quién ha pagado, qué ha entrado y qué se ha gastado sin llevar un Excel aparte.

**Depende de:** 13, 15 · **Módulo:** `tesoreria`, solo web del kraal; en la app la familia ve el pago como pagado, con su recibo.

**Lo que ya hay:** la cuota crea sola los pagos de cada persona y la baja los cierra. Pero un pago solo se puede dar por pagado si la familia envió un justificante.

## Parte 1 · Quién ha pagado

- **Una tabla como la del Excel:** una fila por persona y una columna por plazo, de una cuota, una actividad o un pedido. «Todo» enseña lo pedido, lo pagado y lo que queda. Se filtra por sección y por cómo va.
- **La lista se mantiene sola:** quien entra aparece, quien se va queda con lo que pagó y no se le pide más.
- **Marcar como pagado sin justificante**, a una persona o a varias a la vez: qué han pagado (un plazo o todo lo que queda), cómo (transferencia, en mano u otra forma), qué día y una nota que solo ve tesorería. Sale el recibo, igual que ahora, con su forma de pago.
- **Un justificante por revisar se responde primero.** A esa persona no se la marca a mano, y se dice.
- **Deshacer un error**, con motivo: el pago vuelve a estar pendiente y su recibo queda **anulado, sin borrarse**, para que la numeración no tenga huecos. Solo lo marcado a mano. Queda quién y cuándo.
- **Descargar para Excel** lo que se ve en la tabla: nombre, sección, importes y estados. Nada más. Queda auditado quién lo descargó.

## Parte 2 · Ingresos y gastos

- **mikraal no sabe ni pregunta cuánto hay en el banco.** Lleva la cuenta de lo que entra y lo que sale de cada ronda.
- **Lo que pagan las familias entra solo**, en cuanto un pago queda pagado. Lo que se devuelve sale solo, cuando se anota la devolución.
- **Lo demás lo apunta tesorería:** un gasto o un ingreso (una subvención, una venta), con concepto, importe, fecha y, si se quiere, de qué cuota, actividad o pedido es.
- **El resultado:** lo que ha entrado menos lo que se ha gastado y devuelto, de toda la ronda y de cada cosa. Así se ve si el campamento ha salido a cuenta.
- Se pueden mirar rondas anteriores.
- Un movimiento no se borra ni se cambia: se anula con motivo y se apunta otro.

## Reglas

- Solo quien lleva la tesorería, con el mismo permiso que los pagos.
- mikraal sigue sin tocar el dinero.
- Marcar varios a la vez es todo o nada: si uno ha cambiado mientras tanto, no se marca ninguno y se dice cuál.

## Criterios de aceptación

- Marcar a dos personas el plazo 1 en mano deja dos pagos pagados, dos recibos y 130 € más de ingresos.
- Repetir la petición no duplica pagos ni recibos.
- Una actividad pagada a mano figura como pagada en la inscripción.
- Deshacer deja el pago pendiente, el recibo anulado con su número y 65 € menos de ingresos.
- Con un justificante por revisar, no se puede marcar a mano.
- Con 70 € de familias, 100 € de una subvención y 12 € de autobús, el resultado es 158 €, y el de la salida, lo suyo menos el autobús.
- Un movimiento anulado sigue en la lista, con su motivo, y no cuenta.
- Quien no lleva tesorería y quien es de otro grupo no ve ni cambia nada.

## Fuera

El saldo del banco o de la caja, pagar una parte de un plazo, presupuestos, facturas, categorías de gasto y conexión con el banco.
