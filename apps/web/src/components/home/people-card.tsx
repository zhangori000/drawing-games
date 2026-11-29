import { Fragment } from 'react'

import Link from 'next/link'

import { buttonClassName } from '@/components/ui/button'

import { Carousel, GoToSlideButton } from './carousel'
import {
  CHANGES_SHOWN_AT_FIRST,
  NEXT_CHANGES,
  SHIPPED_CHANGES,
  newestFirst,
  stillNext,
} from './changelog'
import { ChangelogList } from './changelog-list'
import { IdeaBox } from './idea-box'
import {
  Eyebrow,
  PitchTitle,
  QUIET_LINK_CLASS,
  SlideText,
  SlideTitle,
} from './pitch-parts'

/** Who the quote on the homepage is from. Change the name here. */
export const DEVELOPER_NAME = 'Orien'

const IDEA_SLIDE = 1
const CHANGELOG_SLIDE = 2

export function PeopleCard() {
  return (
    <Carousel
      label="Made for the people who play it"
      slides={[
        <Fragment key="slide-0">
          <Eyebrow>Fully transparent</Eyebrow>
          <PitchTitle>Made for the people who play it.</PitchTitle>
          <figure className="m-0 flex flex-col gap-2.5">
            <blockquote className="m-0 text-base leading-6">
              “I got frustrated with how slowly other platforms change. I want
              to build what the people want, as well as I can. So I welcome your
              feedback: literally anything you want related to drawing games.
              Send it to me, and I’ll keep expanding this.”
            </blockquote>
            <figcaption className="text-[13px] font-semibold text-ink/65">
              {DEVELOPER_NAME}, who builds Dual Draw
            </figcaption>
          </figure>
          <GoToSlideButton
            slide={IDEA_SLIDE}
            className={buttonClassName('primary', 'lg', 'mt-auto w-full')}
          >
            Send an idea
          </GoToSlideButton>
          <GoToSlideButton slide={CHANGELOG_SLIDE} className={QUIET_LINK_CLASS}>
            See what changed
          </GoToSlideButton>
        </Fragment>,

        <Fragment key="slide-1">
          <SlideTitle>Send an idea</SlideTitle>
          <SlideText>
            Something you want Dual Draw to do. No account needed. It goes on
            the idea board, where other players can like it.
          </SlideText>
          <IdeaBox />
          <Link href="/ideas" className={QUIET_LINK_CLASS}>
            See the idea board
          </Link>
        </Fragment>,

        <Fragment key="slide-2">
          <SlideTitle>What changed, what’s next</SlideTitle>
          <SlideText>Every change, in the open.</SlideText>
          <ChangelogList
            next={stillNext(NEXT_CHANGES, SHIPPED_CHANGES)}
            shipped={newestFirst(SHIPPED_CHANGES)}
            shownAtFirst={CHANGES_SHOWN_AT_FIRST}
          />
        </Fragment>,
      ]}
    />
  )
}
