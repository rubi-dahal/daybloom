import { useEffect } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useAppStore } from '../store/appStore'

const PETALS = Array.from({ length: 18 }, (_, index) => ({
  id: index,
  x: (index * 53) % 100,
  delay: (index % 6) * 0.08,
  color: ['#C9B8FF', '#BFEBD6', '#FFD3BA', '#BDE0FE', '#FFC8DD'][index % 5],
  rotate: (index * 47) % 360,
}))

/** A small, short celebration when every block of the day is done. */
export function Celebration() {
  const celebrating = useAppStore((state) => state.celebrating)
  const setCelebrating = useAppStore((state) => state.setCelebrating)
  const reduce = useReducedMotion()

  useEffect(() => {
    if (!celebrating) return
    const timer = window.setTimeout(() => setCelebrating(false), reduce ? 4000 : 3200)
    return () => window.clearTimeout(timer)
  }, [celebrating, reduce, setCelebrating])

  return (
    <AnimatePresence>
      {celebrating && (
        <motion.div className="celebration" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setCelebrating(false)}>
          {!reduce && PETALS.map((petal) => (
            <motion.span
              key={petal.id}
              className="petal"
              style={{ left: `${petal.x}%`, background: petal.color }}
              initial={{ y: -40, rotate: petal.rotate, opacity: 0 }}
              animate={{ y: '70vh', rotate: petal.rotate + 180, opacity: [0, 1, 1, 0] }}
              transition={{ duration: 2.6, delay: petal.delay, ease: 'easeOut' }}
            />
          ))}
          <motion.div
            className="celebration-card"
            role="status"
            initial={reduce ? false : { scale: 0.9, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20 }}
          >
            <span className="celebration-emoji" aria-hidden="true">🌸</span>
            <strong>Day complete</strong>
            <span>Every block is done. Lovely work.</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
