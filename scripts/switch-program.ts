/**
 * Switches a database to the current program: deletes all workouts and the old
 * program, keeps body weight and settings. Irreversible: make a backup first.
 *
 *   npx tsx --env-file=.env scripts/switch-program.ts         # only shows what would go
 *   npx tsx --env-file=.env scripts/switch-program.ts --yes   # does it
 */
import { ensureDbMigrated, isTurso } from '../src/lib/db/index'
import { countSwitchData, switchProgram } from '../src/lib/db/switch-program'

const main = async () => {
  console.log(`База: ${isTurso() ? 'Turso (хмара)' : (process.env.DATABASE_URL ?? 'локальний файл')}`)
  if (!process.argv.includes('--yes')) {
    console.log('Зараз у базі:', await countSwitchData())
    console.log('Нічого не змінено. Щоб виконати, додай --yes.')
    return
  }
  await ensureDbMigrated()
  const before = await countSwitchData()
  await switchProgram()
  const after = await countSwitchData()
  console.log('Було:', before)
  console.log('Стало:', after)
  if (after.bodyWeightLogs !== before.bodyWeightLogs) throw new Error('Кількість записів ваги змінилася')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
