# mikraal: common commands. Needs Docker, Java 21 and Node 22.
#   make up && make seed && make test && make bruno
SHELL := /bin/bash
COMPOSE := docker compose -f infra/local/compose.yml --env-file .env
GRADLE := cd backend && ./gradlew --console=plain
C ?=

.PHONY: up down clean seed test load test-backend test-contracts test-bruno-tools contracts bruno bruno-coverage logs

.env:
	cp .env.example .env

## Starts the whole local environment and waits until it is healthy.
up: .env
	$(GRADLE) :app:bootJar :keycloak-extension:jar -q
	$(COMPOSE) up -d --build --wait

## Stops the local environment (data is kept).
down: .env
	$(COMPOSE) down

## Stops the local environment and deletes its data.
clean: .env
	$(COMPOSE) down -v

## Loads the synthetic data from infra/local/seed (idempotent).
seed: .env
	$(COMPOSE) run --rm --no-deps backend --server.port=0 \
	  --mikraal.seed.enabled=true --mikraal.seed.exit=true --mikraal.events.dispatcher-enabled=false

## Every test: backend (with PostgreSQL, OpenFGA, RustFS and Mailpit in containers), contracts and Bruno tools.
test: test-contracts test-bruno-tools test-backend

test-backend:
	$(GRADLE) test

## Load test of the renewal (package 10): 200 groups at once. Two minutes, outside `make test`; prints its figures.
load:
	$(GRADLE) :app:loadTest

test-contracts: contracts/node_modules
	cd contracts && npm test && node tools/generate.mjs --check

test-bruno-tools: bruno/node_modules
	cd bruno && npm test

contracts/node_modules: contracts/package-lock.json
	cd contracts && npm ci --no-audit --no-fund
	touch contracts/node_modules

## Generates contracts/generated/family.yaml and kraal.yaml.
contracts: contracts/node_modules
	cd contracts && node tools/generate.mjs

bruno/node_modules: bruno/package-lock.json
	cd bruno && npm ci --no-audit --no-fund
	touch bruno/node_modules

## Runs the Bruno collections against the local environment (make bruno C=journeys for just one).
bruno: .env bruno/node_modules
	node bruno/tools/run.mjs $(C)

## Fails if an operation in family.yaml or kraal.yaml has no Bruno request.
bruno-coverage: bruno/node_modules
	node bruno/tools/coverage.mjs

## Local backend logs.
logs: .env
	$(COMPOSE) logs -f backend
