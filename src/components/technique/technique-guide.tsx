import { TechniqueFigure, type TechniqueStep } from '@/components/technique/technique-figure'
import type { TechniqueGuide as Guide } from '@/lib/technique/guides'

const STEPS: { step: TechniqueStep; title: string; text: 'start' | 'load' | 'finish' }[] = [
  { step: 'start', title: 'Початкове положення', text: 'start' },
  { step: 'load', title: 'Навантаження', text: 'load' },
  { step: 'return', title: 'Повернення й вихід', text: 'finish' },
]

/** The three illustrated steps of an exercise and its usual mistakes. */
export const TechniqueGuide = ({ guide }: { guide: Guide }) => (
  <div className="flex flex-col gap-6">
    <ol className="flex flex-col gap-6">
      {STEPS.map(({ step, title, text }, i) => (
        <li key={step}>
          <TechniqueFigure drawing={guide.drawing} step={step} className="block max-h-60 w-full" />
          <h3 className="mt-3 font-semibold">
            <span className="text-amber-300">{i + 1}.</span> {title}
            {i === 0 && guide.drawing.view && (
              <span className="font-normal text-muted-foreground"> · {guide.drawing.view.toLowerCase()}</span>
            )}
          </h3>
          <p className="mt-1 text-[15px] leading-relaxed text-zinc-300">{guide[text]}</p>
        </li>
      ))}
    </ol>
    <section>
      <h3 className="font-semibold">Часті помилки</h3>
      <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-[15px] leading-relaxed text-zinc-300 marker:text-orange-300">
        {guide.mistakes.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
    </section>
    <p className="text-sm text-muted-foreground">
      Жовтим виділено, що працює. Блакитна стрілка показує рух, бліда фігура — попереднє положення.
    </p>
  </div>
)
