import { useState, type ReactNode } from 'react'
import { motion, useMotionValue, useTransform, useReducedMotion, type PanInfo } from 'framer-motion'
import { Check, CalendarClock } from 'lucide-react'

interface SwipeRowProps {
  children: ReactNode
  /** Swipe right. */
  onSwipeRight?: () => void
  rightLabel?: string
  /** Swipe left. */
  onSwipeLeft?: () => void
  leftLabel?: string
  className?: string
}

const THRESHOLD = 90

/**
 * Touch-friendly row: swipe right to mark done, left for the secondary
 * action. The same actions are always available as buttons in the row.
 */
export function SwipeRow({ children, onSwipeRight, rightLabel = 'Done', onSwipeLeft, leftLabel = 'Later', className = '' }: SwipeRowProps) {
  const x = useMotionValue(0)
  const reduce = useReducedMotion()
  const [dragging, setDragging] = useState(false)
  const rightOpacity = useTransform(x, [0, THRESHOLD], [0, 1])
  const leftOpacity = useTransform(x, [-THRESHOLD, 0], [1, 0])

  const onDragEnd = (_: unknown, info: PanInfo) => {
    setDragging(false)
    if (info.offset.x > THRESHOLD && onSwipeRight) onSwipeRight()
    else if (info.offset.x < -THRESHOLD && onSwipeLeft) onSwipeLeft()
  }

  return (
    <div className={`swipe-row ${className}`}>
      {onSwipeRight && (
        <motion.div className="swipe-hint swipe-hint-right" style={{ opacity: rightOpacity }} aria-hidden="true">
          <Check size={16} /> {rightLabel}
        </motion.div>
      )}
      {onSwipeLeft && (
        <motion.div className="swipe-hint swipe-hint-left" style={{ opacity: leftOpacity }} aria-hidden="true">
          {leftLabel} <CalendarClock size={16} />
        </motion.div>
      )}
      <motion.div
        className={`swipe-content ${dragging ? 'dragging' : ''}`}
        drag={onSwipeLeft || onSwipeRight ? 'x' : false}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={reduce ? 0.2 : 0.6}
        dragSnapToOrigin
        onDragStart={() => setDragging(true)}
        onDragEnd={onDragEnd}
        style={{ x, touchAction: 'pan-y' }}
      >
        {children}
      </motion.div>
    </div>
  )
}
