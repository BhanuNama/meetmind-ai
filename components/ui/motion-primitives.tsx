'use client'

import { useState, useEffect, useRef } from 'react'
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion'

interface SpotlightCardProps {
  children: React.ReactNode
  className?: string
  onClick?: () => void
}

/**
 * Tactile card with subtle cursor-following surface sheen and spring lift.
 * Zero heavy gradients — uses crisp 1px border & micro-light feedback.
 */
export function SpotlightCard({ children, className = '', onClick }: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement>(null)
  const mouseX = useMotionValue(-300)
  const mouseY = useMotionValue(-300)
  const [hovered, setHovered] = useState(false)

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = cardRef.current?.getBoundingClientRect()
    if (!rect) return
    mouseX.set(e.clientX - rect.left)
    mouseY.set(e.clientY - rect.top)
  }

  return (
    <motion.div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      whileHover={{ y: -2 }}
      whileTap={onClick ? { scale: 0.99 } : undefined}
      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
      onClick={onClick}
      className={`relative overflow-hidden studio-card ${className}`}
    >
      <motion.div
        className="pointer-events-none absolute -inset-px rounded-[inherit] transition-opacity duration-300"
        style={{
          opacity: hovered ? 1 : 0,
          background: useTransform(
            [mouseX, mouseY],
            ([x, y]) =>
              `radial-gradient(240px circle at ${x}px ${y}px, rgba(37, 99, 235, 0.06), transparent 75%)`
          ),
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  )
}

/**
 * Smooth spring-animated numeric counter for KPIs.
 */
export function AnimatedNumber({ value, suffix = '' }: { value: number; suffix?: string }) {
  const spring = useSpring(0, { stiffness: 120, damping: 20 })
  const [display, setDisplay] = useState(value)

  useEffect(() => {
    spring.set(value)
    const unsub = spring.on('change', (latest) => {
      setDisplay(Math.round(latest))
    })
    return () => unsub()
  }, [value, spring])

  return (
    <span className="tabular-nums">
      {display}
      {suffix}
    </span>
  )
}
