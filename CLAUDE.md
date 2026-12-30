@AGENTS.md

# sportapp — трекер тренувань

Мобільний (browser-first, PWA) трекер силових тренувань для одного користувача. Інтерфейс і всі тексти — **українською**.

## Стек
- Next.js 16 (App Router, Server Actions), React 19, Tailwind 4.
- Drizzle ORM + libSQL: прод — Turso на Vercel (`TURSO_DATABASE_URL`), локально — файл `data/workouts.db` (`DATABASE_URL`).
- Тести — Vitest поруч з кодом: `*.test.ts` — чиста логіка без БД; `*.integration.test.ts` — з libSQL у тимчасовому файлі (не `:memory:`). `npm test` запускає обидва.

## Структура
- `src/app/` — маршрути: `/` (наступне тренування), `workout/[sessionId]` (+ `summary`), `workout/weigh-in/[code]`, `history`, `program`, `weight`, `settings`, `guide`.
- `src/app/actions/` — Server Actions; кожна мутація даних проходить тут і викликає `revalidatePath`.
- `src/components/<розділ>/` — клієнтські компоненти (`workout`, `home`, `history`, `weight`, `program`, `settings`, `ui`).
- `src/lib/db/` — схема, підключення, доступ до даних (`workout-sessions.ts` — серце застосунку).
- `src/lib/progression/` — подвійна прогресія з умовою чистої техніки, перерви, форматування підходів.
- `src/lib/technique/` — техніка кожної вправи: тексти (`guides.ts`) і пози для малюнків (`drawings.ts`), ключі з `seed.ts`.
- `src/lib/program/` — черга A/B, каталог вправ і програма (`seed.ts`).
- `drizzle/` — SQL-міграції; `scripts/` — сиди й службові скрипти; `telegram-ingest/` — бот, що створює issues.

## Предметні правила
Повністю — `docs/training-system.md`.
- A і B чергуються без прив’язки до днів; `H` (дім) черги не зсуває. Одне завершене тренування кожного коду на день.
- Історія й прогресія ведуться за вправою (`exercise_logs.exercise_id`), а не за слотом: заміна має власний прогрес.
- Вага росте після двох поспіль чистих сесій на верхній межі. Перерва починається з 22 днів, не раніше.
- Прогресія завжди рахується з завершених сесій; `progression_state`, `week_number`, `mode`, `rotation_*` і
  цільові поля слотів більше не використовуються (колонки лишено, бо міграції тільки додають).
- `set_logs.reps` — секунди, якщо `exercises.measure = 'seconds'`; `weight` для `band` — рівень стрічки 1–3.
- Зміна `seed.ts` не змінює вже заповнену базу: перенеси її `scripts/sync-program.ts` (історія лишається). `scripts/switch-program.ts` видаляє всі тренування й
  програму (вага тіла й налаштування лишаються); без `--yes` лише показує кількість записів.

## Критичні модулі (зміни тут = високий ризик)
`src/lib/db/schema.ts` + `drizzle/`, `src/lib/db/index.ts`, `src/lib/db/workout-sessions.ts`,
`src/lib/progression/*`, `src/lib/program/schedule.ts`, `src/lib/db/switch-program.ts`,
`src/app/actions/*`, `next.config.ts`, `vercel.json`, `.github/workflows/`, `telegram-ingest/`.

## Команди
```bash
npm test            # Vitest
npm run lint        # ESLint (має бути без помилок)
npm run typecheck   # next typegen + tsc --noEmit
npm run dev         # локально на file:./data/workouts.db (або Turso з .env)
```
CI (`.github/workflows/ci.yml`) на кожен PR і push у `main` запускає lint, typecheck і тести.

## Конвеєр issues
Triage → 👤 `needs-refinement` → Refinement → 👤 `approved` → Prioritizer (без AI) → `ready-for-dev`.
Агенти не змінюють код і ніколи не ставлять мітки людського контролю. Кожен агент перевіряє kill switch
`vars.PIPELINE_ENABLED != 'false'` у `if:`. Деталі: `docs/refinement-pipeline.md`, рубрика — `.github/agents/refinement-rubric.md`.
