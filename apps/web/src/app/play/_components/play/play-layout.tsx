'use client'

import {
  createContext,
  useContext,
  type CSSProperties,
  type ReactNode,
} from 'react'

import { useGameViewport } from '@/components/layout/game-viewport'
import { cx } from '@/components/ui/cx'

import {
  playLayoutMode,
  LANDSCAPE_PHONE_MAX_HEIGHT_PX,
  type PlayLayoutMode,
} from '../../_lib/layout-mode'
import { useMediaQuery, useWideLayout } from '../../_lib/use-media-query'

export type { PlayLayoutMode }

export interface PlayChrome {
  readonly mode: PlayLayoutMode
  readonly compactBanner: boolean
  readonly opponentInDock: boolean
  readonly feedInDock: boolean
  readonly timerInBanner: boolean
}

const PlayLayoutContext = createContext<PlayChrome>({
  mode: 'stacked',
  compactBanner: false,
  opponentInDock: false,
  feedInDock: false,
  timerInBanner: false,
})

export function usePlayLayout(): PlayLayoutMode {
  return useContext(PlayLayoutContext).mode
}

export function usePlayChrome(): PlayChrome {
  return useContext(PlayLayoutContext)
}

const SHORT_QUERY = `(max-height: ${LANDSCAPE_PHONE_MAX_HEIGHT_PX}px)`
const COARSE_QUERY = '(pointer: coarse)'

export function usePlayLayoutMode(): PlayLayoutMode {
  const { width, keyboardIndependentLayoutHeight } = useGameViewport()
  const coarse = useMediaQuery(COARSE_QUERY)
  const wideQuery = useWideLayout()
  const shortQuery = useMediaQuery(SHORT_QUERY)
  if (width > 0 && keyboardIndependentLayoutHeight > 0) {
    return playLayoutMode(width, keyboardIndependentLayoutHeight, coarse)
  }
  return !wideQuery ? 'stacked' : shortQuery ? 'wide-short' : 'wide'
}

export function useTypingOnShortLandscape(): boolean {
  const mode = usePlayLayoutMode()
  return useGameViewport().keyboardOpen && mode === 'wide-short'
}

export interface PlayLayoutProps {
  readonly banner: ReactNode
  readonly canvas: ReactNode
  readonly tools?: ReactNode
  readonly dock?: ReactNode
  readonly feed: ReactNode
  readonly opponent: ReactNode
  readonly aside?: ReactNode
}

const GUESSER_SIDEBAR_WIDTH =
  'clamp(19rem, calc(100cqw - (100cqh - 5.5rem) * 4 / 3 - 1rem), 26rem)'

const TYPING_SIDEBAR_WIDTH =
  'clamp(16rem, calc(100cqw - (100cqh - 1rem) * 4 / 3 - 1rem), 26rem)'

const DRAWER_SIDEBAR_WIDTH = '17rem'

const STACKED_PAPER_HEIGHT = 'calc((100cqw - 1rem) * 3 / 4 + 0.75rem)'

function gridFor(
  mode: PlayLayoutMode,
  guessing: boolean,
  nativeKeyboardOnShortLandscape: boolean,
  fitPaneToPaperHeight: boolean,
): CSSProperties {
  switch (mode) {
    case 'stacked':
      return {
        gridTemplateColumns: 'minmax(0, 1fr)',
        gridTemplateRows: fitPaneToPaperHeight
          ? 'minmax(0, max-content) auto minmax(5.25rem, 1fr) auto'
          : 'minmax(0, 1fr) auto auto auto',
        gridTemplateAreas: '"pane" "tools" "side" "dock"',
      }
    case 'wide':
      return {
        gridTemplateColumns: 'minmax(0, 1fr) var(--play-sidebar)',
        gridTemplateRows: 'minmax(0, 1fr) auto auto',
        gridTemplateAreas: '"pane side" "tools side" "dock side"',
      }
    case 'wide-short':
      return nativeKeyboardOnShortLandscape
        ? {
            gridTemplateColumns: `minmax(0, 1fr) ${TYPING_SIDEBAR_WIDTH}`,
            gridTemplateRows: 'auto minmax(0, 1fr)',
            gridTemplateAreas: '"pane dock" "pane side"',
          }
        : {
            gridTemplateColumns: `minmax(0, 1fr) ${guessing ? GUESSER_SIDEBAR_WIDTH : DRAWER_SIDEBAR_WIDTH}`,
            gridTemplateRows: 'auto minmax(0, 1fr) auto',
            gridTemplateAreas: '"pane tools" "pane side" "pane dock"',
          }
  }
}

export function PlayLayout(props: PlayLayoutProps) {
  const { banner, canvas, tools, dock, feed, opponent, aside } = props
  const mode = usePlayLayoutMode()
  const { keyboardOpen, keyboardShown } = useGameViewport()
  const guessing = Boolean(dock)
  const nativeKeyboardOnShortLandscape =
    guessing && keyboardOpen && mode === 'wide-short'
  const chrome: PlayChrome = {
    mode,
    compactBanner:
      guessing && (mode === 'stacked' ? keyboardShown : keyboardOpen),
    opponentInDock: guessing && keyboardShown && mode !== 'wide',
    feedInDock:
      mode === 'stacked'
        ? guessing && keyboardShown
        : nativeKeyboardOnShortLandscape,
    timerInBanner: nativeKeyboardOnShortLandscape,
  }
  const bannerInSide = mode === 'wide-short' && chrome.compactBanner
  const showFeed = !chrome.feedInDock
  const showOpponent = !chrome.opponentInDock
  const showSide =
    mode === 'stacked' ? showFeed : bannerInSide || showFeed || showOpponent
  const fitPaneToPaperHeight = mode === 'stacked' && showSide

  return (
    <PlayLayoutContext value={chrome}>
      <div className="flex min-h-0 flex-1 [container-type:size]">
        <div
          className="grid min-h-0 w-full [--play-sidebar:19rem] xl:[--play-sidebar:23rem]"
          style={gridFor(
            mode,
            guessing,
            nativeKeyboardOnShortLandscape,
            fitPaneToPaperHeight,
          )}
          data-testid="play-layout"
          data-layout={mode}
          data-typing={chrome.feedInDock || chrome.opponentInDock || undefined}
        >
          <div
            className="flex min-h-0 min-w-0 flex-col"
            style={{ gridArea: 'pane' }}
          >
            {bannerInSide ? null : banner}
            <div
              className={cx(
                'relative min-h-0',
                fitPaneToPaperHeight ? 'shrink' : 'flex-1',
                mode === 'stacked'
                  ? cx('px-2', chrome.compactBanner ? 'py-1' : 'pt-2 pb-1')
                  : mode === 'wide'
                    ? 'p-3'
                    : 'p-2',
              )}
              style={
                fitPaneToPaperHeight
                  ? { height: STACKED_PAPER_HEIGHT }
                  : undefined
              }
            >
              {canvas}
            </div>
          </div>
          {tools ? (
            <div
              className={cx(
                'relative min-w-0 bg-[#fffdf7]',
                mode === 'wide-short'
                  ? 'border-b-2 border-l border-black/10'
                  : 'border-t border-black/10',
              )}
              style={{ gridArea: 'tools' }}
            >
              {tools}
            </div>
          ) : null}
          {showSide ? (
            <aside
              aria-label={
                mode === 'wide-short' && guessing
                  ? 'Clue, team feed and opponent'
                  : 'Team feed and opponent'
              }
              className={cx(
                'flex min-h-0 min-w-0 bg-[#efe9de]',
                mode === 'stacked'
                  ? 'gap-2 border-t border-black/10 px-2 py-1.5'
                  : mode === 'wide'
                    ? 'flex-col gap-3 overflow-y-auto overscroll-contain border-l border-black/10 p-3'
                    : 'flex-col overflow-y-auto overscroll-contain border-l border-black/10',
              )}
              style={{ gridArea: 'side' }}
            >
              {bannerInSide ? banner : null}
              {showFeed ? (
                <div
                  className={cx(
                    'flex min-w-0 flex-col',
                    mode === 'wide-short'
                      ? 'order-1 min-h-10 flex-1 px-2 py-1.5'
                      : mode === 'wide'
                        ? 'min-h-24 flex-1'
                        : 'min-h-0 flex-1',
                  )}
                >
                  {feed}
                </div>
              ) : null}
              {showOpponent && opponent !== null ? (
                <div
                  className={cx(
                    'shrink-0',
                    mode === 'stacked' && 'aspect-[4/3] h-full max-w-[60%]',
                    mode === 'wide-short' && 'px-2 pt-2',
                  )}
                >
                  {opponent}
                </div>
              ) : null}
              {aside && mode === 'wide' && !chrome.compactBanner ? (
                <div className="shrink-0">{aside}</div>
              ) : null}
            </aside>
          ) : null}
          {dock ? (
            <div
              className={cx(
                'min-w-0 shrink-0 border-[#181713]',
                mode === 'wide-short'
                  ? cx(
                      'border-l-2',
                      nativeKeyboardOnShortLandscape
                        ? 'border-b-2'
                        : 'border-t-2',
                    )
                  : 'border-t-2',
                mode === 'wide' && 'pb-2',
              )}
              style={{ gridArea: 'dock' }}
            >
              {dock}
            </div>
          ) : null}
        </div>
      </div>
    </PlayLayoutContext>
  )
}
