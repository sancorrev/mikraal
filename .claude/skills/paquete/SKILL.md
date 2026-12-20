---
name: paquete
description: Implementa un paquete de funcionalidad de mikraal por su número, entero o solo una parte (por ejemplo, /paquete 04 o /paquete 04 web)
disable-model-invocation: true
---

Implementa el paquete $ARGUMENTS de `docs/paquetes/`. Si se indica una parte (por ejemplo, `04 backend` o `04 web`), haz solo esa.

1. Lee el archivo del paquete, `docs/paquetes/README.md`, `docs/decisiones-abiertas.md` y, si hay pantallas de la app, `docs/diseno/app/guia-app.md` con las imágenes que cite.
2. Comprueba que los paquetes de los que depende están terminados en el código, no solo en la documentación. Si falta algo, para y dilo.
3. Propón un plan con: archivos que tocarás, migraciones, endpoints, eventos, pantallas y en qué sesiones lo partirías. Señala cada supuesto del que dependa. Espera mi visto bueno.
4. Implementa por el orden de `CLAUDE.md`, empezando por el contrato y los tests de los criterios de aceptación.
5. Al acabar, recorre los criterios uno a uno e indica qué test o comprobación los cubre. Lo que no hayas podido ejecutar, dilo.
6. Actualiza el estado del paquete en la tabla de `docs/paquetes/README.md`.
