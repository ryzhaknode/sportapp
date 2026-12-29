import { PageMain } from '@/components/layout/page-main'
import { ProgramEditor } from '@/components/program/program-editor'
import { getAllTemplates, getSwapGroups } from '@/lib/db/program'

export const dynamic = 'force-dynamic'

const RULES = [
  {
    title: 'Розминка',
    text: '5 хвилин легкого руху, далі 1–2 легкі підходи перед першою вправою на ноги, груди та спину. Їх не записуй.',
  },
  {
    title: 'Черга',
    text: 'Після A йде B, після B знову A. Пропуск нічого не ламає: просто роби наступне. Домашнє тренування черги не зсуває.',
  },
  {
    title: 'Запас',
    text: 'Закінчуй підхід, коли можеш зробити ще 2–3 повтори. До відмови не працюй.',
  },
  {
    title: 'Коли додавати вагу',
    text: 'Усі підходи на верхній межі повторів, техніка чиста, поперек спокійний — двічі поспіль. Застосунок сам запропонує.',
  },
  {
    title: 'Після перерви',
    text: 'До трьох тижнів нічого не змінюється. Від 22 днів — приблизно на 10% легше, від 43 днів — на 15%.',
  },
  {
    title: 'Поперек',
    text: 'Відчувається — зменш вагу або заміни вправу. Болить — зупини її. Біль віддає в ногу, є оніміння чи слабкість — до лікаря.',
  },
]

export default async function ProgramPage() {
  const [templates, swapGroups] = await Promise.all([getAllTemplates(), getSwapGroups()])

  return (
    <PageMain>
      <header>
        <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight">План</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Торкнися вправи, щоб змінити підходи, повтори або саму вправу.
        </p>
      </header>

      <ProgramEditor templates={templates} swapGroups={Object.fromEntries(swapGroups)} />

      <section>
        <h2 className="mb-2 text-lg font-bold">Правила</h2>
        <dl className="flex flex-col divide-y divide-border/70 rounded-2xl bg-card px-4">
          {RULES.map((r) => (
            <div key={r.title} className="py-3">
              <dt className="font-medium">{r.title}</dt>
              <dd className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{r.text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </PageMain>
  )
}
