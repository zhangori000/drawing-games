import {
  Eyebrow,
  PitchTitle,
  PrimaryLink,
  ROWS_CLASS,
  SlideText,
  Tag,
  type TagTone,
} from './pitch-parts'

const TITLE_ID = 'home-community-title'

const EXAMPLES: readonly {
  readonly name: string
  readonly topic: string
  readonly tone: TagTone
}[] = [
  { name: 'BIO 110: cell parts', topic: 'School', tone: 'blue' },
  { name: 'War and Peace, Part 1', topic: 'Books', tone: 'red' },
  { name: 'Spanish 2: kitchen', topic: 'Languages', tone: 'yellow' },
  { name: 'Family game night', topic: 'Game night', tone: 'green' },
]

/** One panel, no slides: the pitch and the way in. */
export function CommunityCard() {
  return (
    <section
      aria-labelledby={TITLE_ID}
      className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4"
    >
      <Eyebrow>Community word packs</Eyebrow>
      <PitchTitle id={TITLE_ID}>Find word packs other people made.</PitchTitle>
      <SlideText>
        Word packs other players shared. Play one as it is, or save a copy and
        change it.
      </SlideText>
      <div>
        <p className="pb-1.5 text-[13px] font-semibold text-ink/65">
          The kind of thing people share
        </p>
        <ul className={ROWS_CLASS}>
          {EXAMPLES.map((example) => (
            <li
              key={example.name}
              className="flex items-center justify-between gap-2 py-2.5"
            >
              <span className="text-[15px] font-semibold leading-snug">
                {example.name}
              </span>
              <Tag tone={example.tone}>{example.topic}</Tag>
            </li>
          ))}
        </ul>
      </div>
      <PrimaryLink href="/words/community">
        Browse community word packs
      </PrimaryLink>
    </section>
  )
}
