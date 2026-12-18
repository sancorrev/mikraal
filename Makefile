# mikraal: comandos comunes. Necesita Docker, Java 21 y Node 22.
#   make arriba && make semilla && make test && make bruno
SHELL := /bin/bash
COMPOSE := docker compose -f infra/local/compose.yml --env-file .env
GRADLE := cd backend && ./gradlew --console=plain
C ?=

.PHONY: arriba abajo limpiar semilla test test-backend test-contratos test-herramientas-bruno contratos contratos-comprobar bruno bruno-cobertura registro

.env:
	cp .env.ejemplo .env

## Levanta todo el entorno local y espera a que esté sano.
arriba: .env
	$(GRADLE) :app:bootJar -q
	$(COMPOSE) up -d --build --wait

## Para el entorno local (los datos se conservan).
abajo: .env
	$(COMPOSE) down

## Para el entorno local y borra sus datos.
limpiar: .env
	$(COMPOSE) down -v

## Carga los datos sintéticos de infra/local/semilla (idempotente).
semilla: .env
	$(COMPOSE) run --rm --no-deps backend --server.port=0 \
	  --mikraal.semilla.activa=true --mikraal.semilla.salir=true --mikraal.eventos.repartidor-activo=false

## Todas las pruebas: backend (con PostgreSQL, OpenFGA, RustFS y Mailpit en contenedores), contratos y herramientas de Bruno.
test: test-contratos test-herramientas-bruno test-backend

test-backend:
	$(GRADLE) test

test-contratos: contratos/node_modules
	cd contratos && npm test && node herramientas/generar.mjs --comprobar

test-herramientas-bruno: bruno/node_modules
	cd bruno && npm test

contratos/node_modules: contratos/package-lock.json
	cd contratos && npm ci --no-audit --no-fund
	touch contratos/node_modules

## Genera contratos/generado/familia.yaml y kraal.yaml.
contratos: contratos/node_modules
	cd contratos && node herramientas/generar.mjs

bruno/node_modules: bruno/package-lock.json
	cd bruno && npm ci --no-audit --no-fund
	touch bruno/node_modules

## Ejecuta las colecciones de Bruno contra el entorno local (make bruno C=recorridos para una sola).
bruno: .env bruno/node_modules
	node bruno/herramientas/ejecutar.mjs $(C)

## Falla si una operación de familia.yaml o kraal.yaml no tiene petición de Bruno.
bruno-cobertura: bruno/node_modules
	node bruno/herramientas/cobertura.mjs

## Registro del backend local.
registro: .env
	$(COMPOSE) logs -f backend
