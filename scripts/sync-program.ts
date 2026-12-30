/**
 * Applies changes of src/lib/program/seed.ts to an existing database. Workouts
 * and body weight stay; exercises that left the program are only archived.
 *
 *   npx tsx --env-file=.env scripts/sync-program.ts
 */
import { ensureDbMigrated, isTurso } from '../src/lib/db/index'
import { syncProgram } from '../src/lib/db/sync-program'

const main = async () => {
  console.log(`База: ${isTurso() ? 'Turso (хмара)' : (process.env.DATABASE_URL ?? 'локальний файл')}`)
  await ensureDbMigrated()
  const { added, removed } = await syncProgram()
  console.log('Додано:', added)
  console.log('Прибрано з плану:', removed)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
