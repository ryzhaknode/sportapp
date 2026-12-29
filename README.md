# Трекер тренувань

Мобільний (browser-first) трекер силових: два короткі тренування A/B по черзі та домашнє на заміну, вага додається лише за чистої техніки. Правила — [docs/training-system.md](docs/training-system.md).

## Локально

```bash
npm install
cp .env.example .env   # опційно; без Turso — file:./data/workouts.db
npm run dev
# → http://localhost:3000
```

База: **файл** `./data/workouts.db` або **Turso** (`TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` у `.env`).

## Vercel + Turso (зал по LTE, Mac не потрібен)

Покрокова інструкція: **[docs/deploy-turso-vercel.md](docs/deploy-turso-vercel.md)**  
Build на Vercel: `npm run build:vercel`.

## Телефон у залі

### Локальна Wi‑Fi (Mac у тій же мережі)

```bash
docker compose up --build -d
```

Відкрий `http://<IP Mac у мережі>:3000` у браузері телефону. Додай на домашній екран (PWA).

### LTE / мобільний інternet (Mac вдома увімкнений)

**Vercel + база на Mac напряму не працює** — Vercel не бачить твій `workouts.db`. Безкоштовна альтернатива без VPS: **[Cloudflare Tunnel](docs/mobile-from-anywhere.md)**:

```bash
# .env: CLOUDFLARE_TUNNEL_TOKEN=...
docker compose --profile tunnel up --build -d
```

Відкривай **HTTPS URL з Cloudflare** на телефоні — повний додаток онлайн, база лишається на Mac.

Для залу без Mac зручніше **Vercel + Turso** (див. вище).

## Знайшли баг?

- **GitHub:** [Issues → Баг](https://github.com/ryzhaknode/sportapp/issues/new/choose)
- **Telegram:** бот ingest (для maintainer — [docs/ingest-triage.md](docs/ingest-triage.md#telegram-ingest))

Triage Agent у GitHub Actions — [docs/ingest-triage.md](docs/ingest-triage.md).

## Тести

```bash
npm test
```

## Маршрути

- **/** — наступне за чергою тренування, кількість за 4 тижні
- **/workout/[id]** — активна сесія, підходи, таймер
- **/history** — історія та графіки вправ
- **/program** — план A, B і дім: підходи, повтори, заміна вправ
- **/settings** — таймер, експорт JSON/CSV
