# 15 · Pagar entero o a plazos, pedidos y lotería

> Lo pidió el usuario el 31 de diciembre de 2026. **Partes 1 y 2, planteamiento aprobado** ese mismo día: van después de las pantallas del 14, y su diseño se enseña antes de programarlo. **Parte 3 (lotería), aplazada:** falta volver a explicarla y decidirla; no se programa. Los apartados «Lo que pidió» son suyos.

**Objetivo:** el grupo da de alta cada cosa una sola vez, aunque unas familias la paguen entera, otras a plazos, otras no la quieran y a cada una le toque un importe distinto.

**Depende de:** 09, 11, 12, 13 · **Módulo:** `tesoreria` (y `actividades` para los plazos de una actividad) · **Sesiones:** 3, una por parte

Valen todas las reglas del [paquete 13](13-pagos.md): mikraal no toca el dinero, cada transferencia lleva su referencia, la tesorería comprueba y se emite un recibo.

## Parte 1 · Entero o a plazos

**Lo que pidió:** la cuota anual son 195 € en tres plazos de 65 €, y quien quiera debe poder pagarlos de una vez, sin que el grupo dé de alta cuatro pagos. Igual con un campamento de 290 €, entero o en dos plazos.

**Lo que ya hay:** una cuota se crea una vez, con 1 a 12 plazos iguales. Falta pagarla de una vez, y los plazos en las actividades.

- En una cuota o actividad con plazos, la familia elige **pagar el siguiente plazo** o **pagar todo lo que queda**. Puede hacerlo también después de haber pagado alguno.
- Pagar todo es **una transferencia, una referencia, un justificante y un recibo**. La tesorería lo comprueba una vez y quedan pagados todos sus plazos.
- Elegir no compromete: hasta enviar el justificante se puede cambiar. Con uno en revisión, esos plazos no se pueden pagar por otro lado.
- Si se rechaza el justificante, los plazos vuelven a como estaban, cada uno con su fecha.
- El grupo pone las fechas de los plazos también en una **actividad**. Por defecto son iguales; puede poner importes distintos, como 100 € de reserva y 190 € después. Siempre suman el total.
- Quien se inscribe cuando ya ha vencido un plazo debe lo mismo: lo vencido se suma al siguiente.
- La inscripción a una actividad figura como pagada cuando está pagada entera. La plaza se tiene desde la firma, como ahora.

**Cómo se hace en el servidor (propuesta técnica):** cada plazo sigue siendo un pago. Pagar todo lo que queda usa la referencia del siguiente plazo, y su justificante **cubre** además los otros: una tabla nueva dice qué pagos cubre cada justificante. Al comprobarlo se pagan todos a la vez y se emite un solo recibo por el total, que se abre desde cualquiera de ellos. Si se rechaza, todos vuelven a estar por pagar. No hay que cambiar los datos que ya existen.

## Parte 2 · Pedidos (polar, uniformidad)

**Lo que pidió:** pagos opcionales. El grupo crea un formulario para pedir uniformidad y a quien lo rellena se le activa un pago pendiente con el importe que haya configurado el grupo.

- El grupo crea un **pedido**: título, artículos con su precio y sus tallas, hasta cuándo se pide y hasta cuándo se paga. Para todo el grupo o para algunas secciones.
- La familia elige para cada hijo artículo, talla y cantidad, y ve el total antes de confirmar. Al confirmar nace **un solo pago** por hijo con ese total.
- Quien no pide nada no debe nada: no sale en sus pagos ni como pendiente del inicio.
- Se puede cambiar o anular hasta que se cierra el pedido, mientras no se haya enviado el justificante.
- El grupo ve quién ha pedido qué, si está pagado y **cuántas unidades de cada talla** hay que encargar, y marca lo entregado.
- Cambiar un precio no toca lo ya pedido.
- **No es un constructor de formularios.** Es un formulario de artículos y tallas, que es lo que hace falta para calcular el importe.

## Parte 3 · Lotería (aplazada, sin aprobar)

**Lo que pidió:** es para todas las familias, si el grupo hace lotería, y se activa a todas como una cuota. En su grupo tocan 48 papeletas por familia, a 3 €; las que se devuelven se pagan a 0,60 €, el beneficio. Cada familia acaba pagando una cantidad distinta y no puede ser tedioso, uno a uno.

```
a pagar = vendidas × precio + devueltas × beneficio
```

| Devuelve | Cuenta | Paga |
|---|---|---|
| 0 | 48 × 3 € | 144 € |
| 10 | 38 × 3 € + 10 × 0,60 € | 120 € |
| 48 | 48 × 0,60 € | 28,80 € |

- El grupo la da de alta **una vez**: papeletas por familia, precio, beneficio, último día para devolver y último día para pagar. Todo configurable: otro grupo puede no cobrar las devueltas (0 €).
- **La familia dice cuántas devuelve** en la app y ve al momento cuánto pagará. **El grupo confirma** al recibirlas en mano, porque una papeleta que no aparece es dinero.
- El grupo confirma en **una sola tabla** con todas las familias, ya rellena con lo que ha dicho cada una: solo corrige las que no cuadran y confirma todas a la vez. También puede rellenarla sin que la familia haya dicho nada.
- El pago se puede hacer cuando el importe es definitivo: al confirmarse la devolución, o enseguida si la familia dice que no devuelve ninguna.
- Pasado el último día, las que no han dicho nada quedan en la tabla como «sin contar». La tesorería las cierra de una vez como vendidas enteras; mikraal no lo hace solo.
- Se puede dar a una familia más papeletas, menos o ninguna.
- **Es un pago por familia, no por hijo.** Hasta ahora todo pago es de un educando. Una familia son los educandos que comparten un tutor, la misma regla que el descuento por hermanos (S437). Lo ve y lo paga quien tenga el derecho «pagar» sobre alguno de ellos, sin nombres de los hijos. Si se agrupa mal a una familia, la tesorería la separa.

## Criterios de aceptación

- Una cuota de 195 € en tres plazos, pagada de una vez, deja un justificante, un recibo de 195 € y los tres plazos pagados.
- Pagar el primer plazo y después el resto suma exactamente 195 €.
- Dos tutores que pagan a la vez, uno un plazo y otro todo: solo se acepta el primero, y al otro se le dice.
- Una familia que no rellena el pedido no tiene ningún pago; quien lo rellena dos veces con el mismo id tiene uno.
- Las unidades por talla coinciden con lo pedido, sin lo anulado.
- 48 papeletas con 10 devueltas son exactamente 120 €.
- Una familia con tres hijos en el grupo tiene una sola lotería.
- Corregir las papeletas después de pagar no cambia el recibo: deja apuntada la diferencia para que la decida la tesorería.
- Quien no tiene el derecho «pagar» no ve ni pedidos con importe ni la lotería.

## Fuera

Existencias y almacén, constructor de formularios general, sorteo y premios, venta a personas que no son familia, tarjeta y Bizum.
