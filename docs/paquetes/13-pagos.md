# 13 · Pagos por transferencia

**Objetivo:** la familia sabe qué debe, paga sin errores en el concepto y tiene su recibo.

**Depende de:** 04, 09, 11, 12 · **Módulo:** `tesoreria` · **Sesiones:** 3

Referencias: [familias-pago.png](../diseno/pantallas/familias-pago.png) y, en la web, [kraal-tesoreria.png](../diseno/pantallas/kraal-tesoreria.png).

**Esas dos imágenes solo valen por los datos que enseñan, no por su aspecto** (lo dijo el usuario el 30 de diciembre de 2026): son anteriores a la estética actual. Las pantallas se diseñan con [guia-app.md](../diseno/app/guia-app.md) y [guia-web-kraal.md](../diseno/guia-web-kraal.md), y se enseñan antes de programarlas.

## Reglas

- **mikraal nunca toca el dinero.** Solo transferencia a la cuenta del grupo. Ni tarjeta, ni Bizum, ni domiciliación.
- Cada pago tiene una **referencia estable y única**, que no cambia nunca. Formato de las pantallas: `NAV26-LHC-7Q4`. Sin caracteres que se confundan (0/O, 1/I) y con un carácter de control.
- La familia transfiere y sube el justificante. El pago queda **en revisión** hasta que la tesorería lo verifica.
- Al verificarlo se genera un **recibo** numerado. Es un recibo, no una factura: nunca se usa esa palabra.
- En una inscripción nueva, la familia no ve ningún pago hasta que la tesorería confirma su plan. Quien ya estaba los ve directamente.
- Ve y paga quien tiene el derecho «pagar»: un tutor o familiar, y también la propia persona si es mayor de edad.
- El descuento por hermanos lo calcula el grupo. La familia lo ve desglosado.
- Modelo genérico de método de pago, aunque hoy solo haya transferencia.

## Estados

```
pendiente → en_revision → pagado
   ↑             └→ rechazado (vuelve a pedir justificante)
pendiente → vencido → en_revision
cualquiera sin pagar → anulado
```

«Vencido» se calcula por fecha. Un justificante enviado a tiempo no pasa a vencido porque la tesorería tarde en mirarlo. El **pago parcial** aparece en las pantallas, pero no en los requisitos: se guarda el importe verificado para admitirlo, y la opción se deja sin construir hasta confirmarlo.

## App

- **Pagos:** lo pendiente arriba con el total, lo que está en revisión y el historial por ronda. Cada pago dice de qué hijo es.
- **Pagar:** importe, fecha límite, beneficiario, IBAN y concepto, cada uno con su botón de copiar. Después, el justificante: foto o archivo, y «Enviar justificante».
- Aviso bajo el concepto: «Escríbelo tal cual. Así sabemos que el pago es tuyo».
- **Sin justificante a mano:** se puede salir y volver. Se explica que el pago no consta hasta enviarlo.
- **Pagado:** recibo en PDF.

Si el IBAN del grupo cambia, la app lo destaca la primera vez. Es un engaño habitual y la familia debe poder comprobarlo con el grupo.

## Web del kraal

- **Justificantes por revisar:** persona, concepto, referencia, importe, visor, y «Marcar pagado» o «Rechazar» con motivo.
- **Crear pago:** *configurado* (concepto, importe, a quién aplica, plazos; se aplica también a quien entra después y se anula a quien causa baja) o *individual* para una familia.
- **Planes por confirmar** de las inscripciones nuevas, con ajustes y su motivo.
- **Ajustes:** cuenta del grupo y descuento por hermanos. Cambiar el IBAN exige volver a identificarse, avisa a toda la coordinación y queda auditado.

## Eventos

Consume `grupo.inscripcion-admitida.v1`, `grupo.persona-dada-de-baja.v1`, `grupo.ronda-abierta.v1` y los de inscripción a actividades. Publica `tesoreria.plan-pagos-propuesto.v1`, `tesoreria.pago-verificado.v1`, `tesoreria.recibo-emitido.v1` y `tesoreria.pago-vencido.v1`.

## Criterios de aceptación

- Copiar el concepto da exactamente la referencia, sin espacios.
- Una inscripción recién admitida no muestra pagos hasta confirmar el plan.
- Un hermano nuevo recalcula el descuento de los plazos futuros, nunca de los ya pagados.
- Los plazos suman exactamente el total, sin céntimos perdidos.
- Con veinte verificaciones a la vez, los recibos no repiten número ni dejan huecos.
- Recibir dos veces `inscripcion-aceptada` crea un solo pago.
- Un tutor sin derecho de pagar no ve importes ni justificantes.
- Cancelar una actividad ya pagada no borra el pago: avisa a la tesorería para que registre la devolución.

## Fuera

Extracto bancario, gastos con OCR, informe de impagos, tarjeta, Bizum, SEPA, conciliación y becas.
