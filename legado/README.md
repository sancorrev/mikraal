# Código anterior (tareas del kraal)

Aquí está, intacto, lo que había antes de los paquetes de familias: el servicio `services/activities`, el
BFF `bff/web`, la web de tareas `web/`, sus contratos (`contracts/`), el modelo de OpenFGA (`authz/`) y su
entorno local (`dev/`, `docker-compose.yml`).

Se movió aquí el 18 de diciembre de 2026, al empezar el paquete 00, porque:

- su arquitectura (un servicio y un BFF desplegables por separado) choca con la regla de un único backend;
- las tareas del kraal están fuera de los paquetes actuales (`docs/paquetes/README.md`);
- `web/` queda para la gestión de familias del kraal.

No forma parte del `Makefile` ni de CI. Si las tareas vuelven al alcance, se reescriben como un módulo del
backend; este código sirve de referencia.
