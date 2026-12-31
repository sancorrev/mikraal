# 16 · Pagar en la app y banco conectado

> **Aplazado por el usuario el 31 de diciembre de 2026**, el mismo día que lo pidió. No se programa. La parte 2 (banco conectado) la ve innecesaria, porque el control es manual: lo sustituye el [paquete 17](17-control-de-pagos.md). Si se retoma, cambia dos reglas del [paquete 13](13-pagos.md): «solo transferencia» y «la tesorería comprueba cada justificante». Se mantiene la principal: **mikraal nunca toca el dinero**.

**Lo que pidió:** pagar desde la app, con Stripe o algo similar, y con Apple Pay o la *wallet* del móvil. Que cada grupo configure la cuenta donde cobra. Que el dinero se cuente solo, sin intervención de la tesorería. Que la app se conecte al banco para ver ingresos y gastos y clasificarlos, sin registrarlos a mano. En el kraal, solo ver: nunca hacer transferencias.

**Depende de:** 13, 15 · **Módulo:** `tesoreria`

## Parte 1 · Pagar en la app

- **Proveedor propuesto: Stripe**, con cuentas conectadas (Connect). Cada grupo tiene **su propia cuenta de Stripe** y el dinero va de la familia a ella, y de ahí a su banco. No pasa por mikraal.
- **Cómo se configura:** tesorería pulsa «Activar pagos en la app», Stripe pide los datos de la asociación y de quien la representa, y vuelve. mikraal no ve ni guarda esos documentos.
- **Con qué se paga:** Apple Pay, Google Pay, tarjeta y Bizum. Los datos de la tarjeta se escriben en un campo de Stripe: no pasan por mikraal.
- **Se da por pagado cuando lo confirma Stripe al servidor**, con aviso firmado e idempotente, no cuando lo dice el móvil. En ese momento sale el recibo. Sin justificante ni revisión.
- Vale para todo lo que ya se cobra: cuota (un plazo o lo que queda), actividad y pedido.
- **La transferencia sigue** para quien la prefiera y para los grupos que no activen lo anterior.
- **Devoluciones:** las hace el grupo en su panel de Stripe; mikraal se entera y las anota. Un pago disputado ante el banco avisa a la tesorería.
- A Stripe no se le manda el nombre del educando ni para qué es el pago: solo la referencia.

### Lo que cuesta

Lo paga el grupo, por cada pago. Tarifa europea estándar, según varias guías de 2026: **1,5 % + 0,25 €**. Es también la que una de ellas da para Bizum. **Hay que confirmarla en la web de Stripe antes de decidir.**

| Pago | Comisión | Le llega al grupo |
|---|---|---|
| Un plazo de 65 € | 1,23 € | 63,77 € |
| La cuota entera, 195 € | 3,18 € | 191,82 € |
| Un campamento de 290 € | 4,60 € | 285,40 € |

- No se puede cobrar un recargo a la familia por pagar con tarjeta. El grupo la asume o la tiene en cuenta al fijar la cuota.
- Pagar entero sale más barato que en tres plazos: 3,18 € frente a 3,69 €.
- El descuento de Stripe para entidades sin ánimo de lucro exige que más del 80 % sean donaciones. Las cuotas no cuentan, así que no aplica.

## Parte 2 · El banco conectado

- **Un proveedor con licencia** lee la cuenta del grupo. mikraal no necesita licencia propia si trabaja bajo la del proveedor. Candidato: **Enable Banking**, que dice cubrir cuentas de empresa y permite trabajar bajo su licencia. Alternativas: Tink y Salt Edge.
- **Solo lectura.** Se contrata únicamente el acceso a información, no el de iniciar pagos: mikraal no podrá mover dinero ni por error.
- **Cómo se conecta:** tesorería elige su banco, entra en la página del banco y lo autoriza. mikraal nunca ve sus claves.
- **Cada unos seis meses hay que volver a autorizarlo**; se avisa antes. Sin nadie delante, muchos bancos permiten cuatro lecturas al día: no es al instante.
- **Las transferencias de las familias se dan por pagadas solas** si la referencia y el importe coinciden exactamente. Con eso el justificante deja de hacer falta. Si algo no cuadra, queda en «Por aclarar» con una propuesta: nunca se adivina.
- **Los ingresos de Stripe llegan agrupados.** Se cruzan con los pagos que incluyen, para no contarlos dos veces.
- **Los gastos aparecen solos** y se clasifican por categoría y actividad. Una corrección se recuerda para la próxima vez.
- **Qué se ve:** saldo, ingresos y gastos del mes, resultado de cada actividad y lo que falta por clasificar.
- **Privacidad:** el extracto lleva nombres e IBAN de familias. Va cifrado, solo lo ve la tesorería, cada acceso queda auditado y se fija cuánto se guarda. Nunca sale en registros ni avisos.

## Qué deja de hacer la tesorería

| Hoy | Con las dos partes |
|---|---|
| Comprobar cada justificante en el banco | Nada, salvo lo que no cuadre |
| Emitir recibos al comprobar | Salen solos |
| Apuntar gastos | Clasificar los que mikraal no reconozca |
| Cuadrar cuentas | Mirar el balance |

Sigue siendo suyo: cuotas, planes, recordatorios, devoluciones y lo que se paga en mano.

## Orden que propongo

1. **Parte 1, en local** con un cobro simulado, junto con las pantallas del 15: la de pagar cambia, así que se diseña una sola vez.
2. **Probar con Stripe de verdad en su modo de pruebas**, que no mueve dinero. Necesita una cuenta de Stripe y sus claves de prueba.
3. **Parte 2, en local** con un banco simulado: conectar, cuadrar, clasificar y ver el balance.
4. **Banco real.** Necesita contrato con el proveedor.

Las partes 1 y 2 van detrás de una interfaz propia, con un adaptador simulado para local, para poder cambiar de proveedor.

## Sin confirmar

- La tarifa oficial de Stripe en España, y si Bizum funciona cobrando directamente en la cuenta de cada grupo. Stripe tiene que aprobar Bizum en cada cuenta.
- El precio de Enable Banking: no publica tarifas, y hay indicios de una factura mínima mensual.
- Si el banco de tu grupo está cubierto para cuentas de asociación.
- Con asesoría legal: el encargo de tratamiento con los dos proveedores, y cuánto se guarda el extracto (D6).

## Fuera

Hacer transferencias, domiciliar recibos, guardar tarjetas, y que mikraal cobre una comisión.
