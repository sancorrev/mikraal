# Montar todo y probar la app

De cero a crear una cuenta y pedir plaza en un grupo, en tu ordenador y con datos inventados. Comprobado en Linux el 28 de
diciembre de 2026, con una copia recién descargada.

Hay dos formas:

- **[Rápida](#rápida-solo-las-pantallas):** solo las pantallas, con respuestas inventadas. No necesita Docker ni Java.
- **[Completa](#completa-con-el-backend-de-verdad):** con el backend, la base de datos, el correo y el acceso reales, todo en
  tu ordenador.

## Qué instalar

| Programa | Para qué | Comprobar |
|---|---|---|
| Git | Descargar el proyecto | `git --version` |
| [Node](https://nodejs.org) 22 o posterior | La app y, en la completa, las páginas de acceso | `node -v` |
| pnpm 10 | La app. Con Node puesto: `npm install -g pnpm@10.28.0` | `pnpm -v` |
| [Docker](https://docs.docker.com/get-docker/) con Compose, **abierto** | Solo la completa | `docker compose version` |
| [Java 21](https://adoptium.net) (JDK) | Solo la completa: compilar el backend | `java -version` |
| `make` | Solo la completa. En Mac: `xcode-select --install` | `make -v` |

En Windows, trabaja dentro de [WSL 2](https://learn.microsoft.com/windows/wsl/install), también para descargar el proyecto.

Usa **Chrome o Firefox**. En Safari la forma completa no funciona: no guarda la cookie de la sesión en `http://localhost`.

## Descargar el proyecto

De momento el trabajo está en esta rama, no en `main`:

```bash
git clone -b claude/busy-cerf-1d5f08 https://github.com/sancorrev/mikraal.git
```

```bash
cd mikraal
```

Si ya lo tenías, ve a [Si ya lo tenías montado](#si-ya-lo-tenías-montado).

## Rápida: solo las pantallas

```bash
cd web
```

```bash
pnpm install
```

```bash
pnpm dev
```

Abre <http://localhost:3000>.

- **Entrar:** `carla.molina@example.com` con cualquier contraseña.
- **Crear cuenta:** el código del correo es siempre `482913`.
- <http://localhost:3000/simulador>: que el servidor vaya lento, falle o se quede sin conexión.
- **Dentro de la app:** entra con Carla y verás el inicio con lo pendiente de Nora y Mario. En `/simulador`, «Familia» elige otra
  situación (al día, un documento caducado, sin permiso, varios grupos, una invitación, tu propia ficha…) y te lleva al inicio.
- <http://localhost:3000/galeria>: todos los componentes.

Para parar, `Ctrl + C`.

**En el móvil**, con la misma wifi: `pnpm build` y después `pnpm start`. En el móvil, abre la dirección que sale en «Network».
Solo vale con la forma rápida.

## Completa: con el backend de verdad

### 1. Arrancar los servicios

Desde la raíz del proyecto:

```bash
make up
```

La primera vez descarga bastante y puede tardar varios minutos. Crea el archivo `.env` con contraseñas de prueba, compila el
backend y espera a que todo responda. Después, los datos inventados:

```bash
make seed
```

### 2. Arrancar la app

En otra terminal, desde la raíz:

```bash
cd web
```

```bash
pnpm install
```

```bash
MIKRAAL_DATA=api MIKRAAL_API_URL=http://localhost:8080 pnpm dev
```

Abre <http://localhost:3000>. Tiene que ser `localhost` y el puerto 3000: es la única dirección que acepta el acceso. Para
verla a tamaño de móvil, en Chrome: `F12` y el icono del móvil.

### 3. Crear una cuenta y pedir plaza

1. Pulsa **Crear cuenta**. Se abre la página de acceso, que está en otra dirección (`localhost:8180`).
2. Escribe un correo inventado que acabe en `@example.com`. No sale ningún correo de verdad.
3. Abre el buzón de pruebas, <http://localhost:8025>, y pulsa el enlace del mensaje **en el mismo navegador**. Vale
   60 minutos.
4. Elige una contraseña de al menos 12 caracteres.
5. De vuelta en la app, rellena «¿Cómo te llamas?» y marca las dos casillas.
6. Busca **Brezo**, abre el grupo y pulsa **Pedir plaza**. Sigue los pasos hasta «Solicitud en marcha».

Para comprobar que ha llegado al grupo, desde la raíz:

```bash
docker compose -f infra/local/compose.yml --env-file .env exec postgres psql -U postgres -d mikraal -c "select name, status, submitted_at from groups.enrollment_application order by submitted_at desc nulls last limit 5"
```

La tuya sale con `submitted`. Todavía no hay pantalla para que el grupo la admita.

### 4. Entrar con una familia que ya está en un grupo

Pulsa **Ya tengo cuenta**. La contraseña de todas es la que pone en `SEED_PASSWORD`, en el archivo `.env`.

| Correo | Quién es |
|---|---|
| `ana.campos@example.com` | Madre de Lucía y Mario, en Brezo 214 |
| `javier.herrero@example.com` | Padre de Lucía y Mario |
| `sofia.navarro@example.com` | 18 años, lleva su propia ficha |
| `ivan.hernandez@example.com` | Padre de Noa, en Drago 77 |

Con Ana puedes ver el inicio y las fichas de Lucía y Mario, entregar un documento, retirar el envío, y leer y firmar. Si al
enviar un documento sale siempre «Falta por subir una foto», actualiza el proyecto y repite `make up`.

Con Sofía ves «Mi ficha»: sus documentos y quién puede actuar por ella.

Las cuentas del kraal (Marta, Pablo, Irene…) piden además un código de un solo uso, y su web aún no tiene pantalla de
entrada: no las necesitas para probar la app.

Una vez dentro, la sesión dura **30 días**, uses la app o no. Puedes cerrarla antes, aquí o en todos los dispositivos.

## Qué funciona ya y qué no

| Sí | Aún no |
|---|---|
| Crear cuenta, entrar y cerrar sesión, aquí o en todos los dispositivos | Cambios de datos, ficha de salud, renovación y avisos: el inicio lleva a una pantalla que lo dice |
| Buscar grupo y pedir plaza para un hijo | «Para mí», «Ya estoy dentro» y escanear el QR |
| Cerrar la app a mitad y seguir donde estabas | Cambiar la contraseña desde la app |
| Inicio con lo pendiente, ficha de cada hijo y sus documentos | Que el grupo responda desde su web |
| Entregar un documento, verlo en revisión y retirarlo | |
| Leer y firmar por uno o varios hijos, y descargar la copia | |
| Cambiar tus datos y el idioma | |
| Aceptar o rechazar una invitación, y cambiar de grupo | Abrir la invitación desde el enlace del correo |
| Llevar tu propia ficha y decidir quién actúa por ti | |

## Ver la web del kraal

Solo su base, con datos inventados. Desde `web/`:

```bash
pnpm dev:kraal
```

- <http://localhost:3001/galeria/marco/censo>: el menú y una tabla de ejemplo.
- <http://localhost:3001/galeria>: los componentes.
- <http://localhost:3001/simulador>: cambiar de cargo y ver qué cambia.

## Si ya lo tenías montado

Desde la raíz del proyecto:

```bash
git pull
```

Con la forma rápida, basta con `pnpm install` en `web/` y arrancar la app otra vez. Con la completa, además:

```bash
make up
```

```bash
docker compose -f infra/local/compose.yml --env-file .env up -d --force-recreate --wait keycloak
```

La segunda vuelve a crear el acceso: se pierden las cuentas que hayas creado a mano y vuelven las de la tabla. Los datos de los grupos se
conservan, así que no hace falta repetir `make seed`. `make up` necesita ahora Node 22 o posterior, porque también prepara las
páginas de acceso.

## Direcciones útiles

| Qué | Dónde |
|---|---|
| App de familias | <http://localhost:3000> |
| Web del kraal | <http://localhost:3001> |
| Buzón de pruebas | <http://localhost:8025> |
| Backend, para ver si responde | <http://localhost:8080/health> |
| Administración del acceso (usuario `admin`, contraseña `KEYCLOAK_ADMIN_PASSWORD` del `.env`) | <http://localhost:8180> |

## Parar, seguir otro día y empezar de cero

Todo desde la raíz del proyecto. La app se para con `Ctrl + C`. Los servicios, sin perder nada:

```bash
docker compose -f infra/local/compose.yml --env-file .env stop
```

Para seguir otro día, `make up` y otra vez la app.

Para borrarlo todo y empezar de cero:

```bash
make clean
```

```bash
make up && make seed
```

**`make down` no sirve para seguir otro día:** guarda la base de datos, pero borra las cuentas que hayas creado en la página
de acceso, y ya no podrás entrar con ellas. Las de la tabla de arriba sí vuelven.

## Si algo falla

| Qué pasa | Qué hacer |
|---|---|
| `KEYCLOAK_APP_SECRET` o `KEYCLOAK_KRAAL_SECRET`, `is missing a value` | Tu `.env` es de antes de que hicieran falta. Copia de `.env.example` a tu `.env` la línea que nombra el mensaje y repite `make up` |
| `port is already allocated` o `EADDRINUSE` | Otro programa usa ese puerto. Hacen falta libres 3000, 5432, 8080, 8082, 8180, 8025, 1025, 9000 y 9001 |
| `Cannot connect to the Docker daemon` | Docker no está abierto |
| La app dice «Ahora mismo no podemos hacerlo» o «Algo ha fallado por nuestra parte» | Mira si <http://localhost:8080/health> responde. Si no, `make up` |
| «Crear cuenta» no lleva a la página de acceso, sino a una de la app | Está con datos inventados: arráncala con las dos variables `MIKRAAL_…` |
| No consigues entrar | Mira que no sea Safari y que la dirección sea `localhost`, no `127.0.0.1` ni otra |
| Las páginas de acceso tienen el aspecto de Keycloak, no el de mikraal | Tu Keycloak es de antes: [Si ya lo tenías montado](#si-ya-lo-tenías-montado) |
| El enlace del correo ha caducado | Pulsa otra vez **Crear cuenta** con el mismo correo y te llega otro |
| No llega ningún correo | Hay un límite de cinco por hora para cada dirección. Usa otra, o vuelve a crear Keycloak con la orden de debajo de esta tabla |
| Te pide entrar otra vez antes de 30 días | La sesión dura 30 días desde que entras. Si acaba antes, tu Keycloak es de antes de fijar esa duración o se ha vuelto a crear desde que entraste. Lo primero se arregla volviéndolo a crear, con la orden de debajo de esta tabla |
| Un documento no se sube desde la app | Tu almacén es de antes de admitirlo: repite `make up`. La dirección tiene que ser `http://localhost:3000` |
| No sabes qué le pasa al backend | `make logs` enseña lo que va diciendo |

Para volver a crear Keycloak, desde la raíz. Se pierden las cuentas que hayas creado a mano; las de la tabla vuelven:

```bash
docker compose -f infra/local/compose.yml --env-file .env up -d --force-recreate --wait keycloak
```

## Pasar las pruebas

No hace falta para probar la app. Desde la raíz, con los servicios arrancados: `make test` (backend) y `make bruno` (la API
entera). Desde `web/`: `pnpm test` y `pnpm e2e:real`, que necesita el puerto 3000 libre.
