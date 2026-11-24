'use client'

import { DrawingToolbar } from '@/components/drawing/drawing-toolbar'
import {
  drawingHistoryState,
  type DrawingTools,
} from '@/components/drawing/use-drawing-tools'
import { useCanvasDrawing } from '@/lib/realtime/use-canvas'

import { useRoomSession } from '../room-session'
import { usePlayLayout } from './play-layout'

export function DrawerToolbar({
  canvasId,
  tools,
}: {
  readonly canvasId: string
  readonly tools: DrawingTools
}) {
  const { canvasStore, actions } = useRoomSession()
  const drawing = useCanvasDrawing(canvasStore, canvasId)
  const history = drawingHistoryState(drawing)
  const layout = usePlayLayout()
  return (
    <DrawingToolbar
      tool={tools.tool}
      onToolChange={tools.setTool}
      color={tools.color}
      onColorChange={tools.selectPenColor}
      width={tools.width}
      onWidthChange={tools.selectPenWidth}
      canUndo={history.canUndo}
      canRedo={history.canRedo}
      canClear={history.canClear}
      onOps={(ops) => actions.sendDrawing(canvasId, ops)}
      layout={
        layout === 'wide' ? 'strip' : layout === 'stacked' ? 'rows' : 'panel'
      }
      className={layout === 'wide' ? 'flex-wrap justify-center' : undefined}
    />
  )
}
