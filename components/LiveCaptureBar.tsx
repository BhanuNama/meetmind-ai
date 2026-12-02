'use client'

import { useState, useRef, useEffect } from 'react'
import { Monitor, Mic, StopCircle, Radio, Waves } from 'lucide-react'
import { toast } from 'sonner'
import { SilenceAwareVADCapture, type CaptureSourceMode } from '@/lib/audio/vadCapture'

interface LiveCaptureBarProps {
  onCaptureComplete: (file: File) => void
  disabled?: boolean
}

export function LiveCaptureBar({ onCaptureComplete, disabled }: LiveCaptureBarProps) {
  const [mode, setMode] = useState<CaptureSourceMode>('tab+mic')
  const [capturing, setCapturing] = useState(false)
  const [elapsedSecs, setElapsedSecs] = useState(0)
  const [rmsLevel, setRmsLevel] = useState(0)
  const [isSpeech, setIsSpeech] = useState(false)
  const [chunkCount, setChunkCount] = useState(0)

  const captureRef = useRef<SilenceAwareVADCapture | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  const startCapture = async () => {
    if (disabled || capturing) return
    setChunkCount(0)
    setElapsedSecs(0)

    const vad = new SilenceAwareVADCapture({
      mode,
      onRms: (rms, speech) => {
        setRmsLevel(Math.min(1, rms * 12))
        setIsSpeech(speech)
      },
      onChunk: () => {
        setChunkCount((c) => c + 1)
      },
      onError: (err) => {
        toast.error('Live capture failed', { description: err.message })
        setCapturing(false)
        if (timerRef.current) clearInterval(timerRef.current)
      },
    })

    try {
      await vad.start()
      captureRef.current = vad
      setCapturing(true)
      timerRef.current = setInterval(() => setElapsedSecs((s) => s + 1), 1000)
    } catch {
      // handled in onError
    }
  }

  const stopCapture = async () => {
    if (!captureRef.current) return
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    try {
      const file = await captureRef.current.stop()
      setCapturing(false)
      setRmsLevel(0)
      onCaptureComplete(file)
    } catch {
      toast.error('Failed to finalize recording')
      setCapturing(false)
    }
  }

  const fmt = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

  return (
    <div
      className="rounded-2xl p-4 space-y-3"
      style={{
        background: capturing ? 'var(--danger-bg)' : 'var(--surface-2)',
        border: `1.5px solid ${capturing ? 'var(--danger-border)' : 'var(--border-2)'}`,
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className="h-7 w-7 rounded-lg flex items-center justify-center"
            style={{ background: capturing ? 'var(--danger)' : 'var(--accent-light)' }}
          >
            <Radio className="h-3.5 w-3.5" style={{ color: capturing ? '#fff' : 'var(--accent)' }} />
          </div>
          <div>
            <p className="text-xs font-bold" style={{ color: 'var(--text-1)' }}>
              Zero-Upload Live Capture (VAD)
            </p>
            <p className="text-[11px]" style={{ color: 'var(--text-3)' }}>
              Silence-gated Chrome tab &amp; mic capture
            </p>
          </div>
        </div>

        {!capturing && (
          <div className="flex items-center gap-1 rounded-lg p-0.5" style={{ background: 'var(--surface)' }}>
            {([
              { id: 'tab+mic', label: 'Tab + Mic' },
              { id: 'tab', label: 'Tab' },
              { id: 'mic', label: 'Mic' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className="px-2 py-1 rounded-md text-[11px] font-semibold transition-colors"
                style={{
                  background: mode === opt.id ? 'var(--accent)' : 'transparent',
                  color: mode === opt.id ? '#fff' : 'var(--text-3)',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {capturing ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full animate-pulse" style={{ background: 'var(--danger)' }} />
              <span className="text-xs font-mono font-bold" style={{ color: 'var(--danger)' }}>
                {fmt(elapsedSecs)}
              </span>
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                style={{
                  background: isSpeech ? 'rgba(16, 185, 129, 0.14)' : 'var(--surface)',
                  color: isSpeech ? '#059669' : 'var(--text-3)',
                }}
              >
                {isSpeech ? 'Speech detected' : 'Silence pause'}
              </span>
              <span className="text-[11px] font-medium" style={{ color: 'var(--text-3)' }}>
                {chunkCount} VAD cut{chunkCount === 1 ? '' : 's'}
              </span>
            </div>

            <button
              type="button"
              onClick={stopCapture}
              className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold"
              style={{ background: 'var(--danger)', color: '#fff' }}
            >
              <StopCircle className="h-3.5 w-3.5" />
              Stop &amp; Attach
            </button>
          </div>

          {/* Live RMS meter */}
          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface)' }}>
            <div
              className="h-full rounded-full transition-all duration-75"
              style={{
                width: `${Math.max(4, Math.round(rmsLevel * 100))}%`,
                background: isSpeech ? '#10b981' : 'var(--text-3)',
              }}
            />
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={startCapture}
          disabled={disabled}
          className="w-full h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 btn-ghost transition-colors"
          style={{ border: '1.5px solid var(--border-2)' }}
        >
          {mode === 'mic' ? <Mic className="h-3.5 w-3.5" /> : <Monitor className="h-3.5 w-3.5" />}
          <Waves className="h-3.5 w-3.5 opacity-60" />
          Capture {mode === 'tab+mic' ? 'Google Meet / Zoom Tab + Mic' : mode === 'tab' ? 'Browser Tab Audio' : 'Microphone (VAD)'}
        </button>
      )}
    </div>
  )
}
