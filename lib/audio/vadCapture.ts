'use client'

export type CaptureSourceMode = 'tab+mic' | 'tab' | 'mic'

export interface VADCaptureOptions {
  mode: CaptureSourceMode
  silenceThreshold?: number      // RMS threshold below which audio is considered silence (default 0.015)
  silenceDurationMs?: number     // Consecutive silence ms to trigger a clean cut (default 450)
  minChunkMs?: number            // Minimum chunk duration before allowing a silence cut (default 3000)
  maxChunkMs?: number            // Hard ceiling per chunk (default 45000)
  frameIntervalMs?: number       // Analysis frame interval (default 50)
  onChunk?: (blob: Blob, index: number, durationMs: number) => void
  onRms?: (rms: number, isSpeech: boolean) => void
  onStateChange?: (state: 'idle' | 'capturing' | 'stopped') => void
  onError?: (err: Error) => void
}

/**
 * Algorithm 3: Silence-Aware WebAudio VAD Capture (Zero-Upload Mode).
 * Mixes Chrome Tab Audio (getDisplayMedia) and/or Microphone (getUserMedia) via AudioContext,
 * monitors 50ms RMS frames, and flushes MediaRecorder blobs strictly at natural speech pauses
 * (RMS < threshold for >= 450ms, max chunk 45s).
 */
export class SilenceAwareVADCapture {
  private options: Required<Omit<VADCaptureOptions, 'onChunk' | 'onRms' | 'onStateChange' | 'onError'>> &
    Pick<VADCaptureOptions, 'onChunk' | 'onRms' | 'onStateChange' | 'onError'>

  private audioCtx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private streams: MediaStream[] = []
  private mixedStream: MediaStream | null = null
  private recorder: MediaRecorder | null = null
  private monitorTimer: ReturnType<typeof setInterval> | null = null

  private currentChunkParts: BlobPart[] = []
  private allBlobs: Blob[] = []
  private chunkIndex = 0
  private chunkStartMs = 0
  private silenceAccumMs = 0
  private hasSpeechInChunk = false
  private isStopping = false
  private mimeType = 'audio/webm'

  constructor(options: VADCaptureOptions) {
    this.options = {
      mode: options.mode,
      silenceThreshold: options.silenceThreshold ?? 0.015,
      silenceDurationMs: options.silenceDurationMs ?? 450,
      minChunkMs: options.minChunkMs ?? 3000,
      maxChunkMs: options.maxChunkMs ?? 45000,
      frameIntervalMs: options.frameIntervalMs ?? 50,
      onChunk: options.onChunk,
      onRms: options.onRms,
      onStateChange: options.onStateChange,
      onError: options.onError,
    }
  }

  async start(): Promise<void> {
    try {
      this.isStopping = false
      this.allBlobs = []
      this.chunkIndex = 0

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.audioCtx = new AudioCtx()
      const destination = this.audioCtx.createMediaStreamDestination()
      this.analyser = this.audioCtx.createAnalyser()
      this.analyser.fftSize = 1024

      const inputStreams: MediaStream[] = []

      if (this.options.mode === 'tab' || this.options.mode === 'tab+mic') {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          audio: true,
          video: true, // Required by Chrome to allow tab audio sharing
        })
        // Drop video tracks immediately — audio-only capture
        displayStream.getVideoTracks().forEach((track) => track.stop())

        if (displayStream.getAudioTracks().length === 0) {
          displayStream.getTracks().forEach((t) => t.stop())
          throw new Error('No tab audio track shared. Check "Share tab audio" in the Chrome picker.')
        }

        inputStreams.push(displayStream)
        const tabSource = this.audioCtx.createMediaStreamSource(displayStream)
        tabSource.connect(this.analyser)
        tabSource.connect(destination)
      }

      if (this.options.mode === 'mic' || this.options.mode === 'tab+mic') {
        const micStream = await navigator.mediaDevices.getUserMedia({ audio: true })
        inputStreams.push(micStream)
        const micSource = this.audioCtx.createMediaStreamSource(micStream)
        micSource.connect(this.analyser)
        micSource.connect(destination)
      }

      this.streams = inputStreams
      this.mixedStream = destination.stream
      this.mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm'

      this.startSegmentRecorder()
      this.startVADMonitor()
      this.options.onStateChange?.('capturing')
    } catch (err) {
      await this.cleanup()
      const error = err instanceof Error ? err : new Error('Failed to start capture')
      this.options.onError?.(error)
      throw error
    }
  }

  private startSegmentRecorder(): void {
    if (!this.mixedStream) return
    this.currentChunkParts = []
    this.chunkStartMs = Date.now()
    this.silenceAccumMs = 0
    this.hasSpeechInChunk = false

    const mr = new MediaRecorder(this.mixedStream, { mimeType: this.mimeType })
    mr.ondataavailable = (e) => {
      if (e.data.size > 0) this.currentChunkParts.push(e.data)
    }
    mr.onstop = () => {
      const durationMs = Date.now() - this.chunkStartMs
      if (this.currentChunkParts.length > 0) {
        const blob = new Blob(this.currentChunkParts, { type: this.mimeType })
        this.allBlobs.push(blob)
        this.options.onChunk?.(blob, this.chunkIndex, durationMs)
        this.chunkIndex += 1
      }
      if (!this.isStopping && this.mixedStream) {
        this.startSegmentRecorder()
      }
    }

    mr.start(250)
    this.recorder = mr
  }

  private startVADMonitor(): void {
    if (!this.analyser) return
    const buffer = new Float32Array(this.analyser.fftSize)

    this.monitorTimer = setInterval(() => {
      if (!this.analyser || this.isStopping) return

      this.analyser.getFloatTimeDomainData(buffer)
      let sumSq = 0
      for (let i = 0; i < buffer.length; i++) {
        sumSq += buffer[i] * buffer[i]
      }
      const rms = Math.sqrt(sumSq / buffer.length)
      const isSpeech = rms >= this.options.silenceThreshold

      this.options.onRms?.(rms, isSpeech)

      if (isSpeech) {
        this.hasSpeechInChunk = true
        this.silenceAccumMs = 0
      } else {
        this.silenceAccumMs += this.options.frameIntervalMs
      }

      const elapsed = Date.now() - this.chunkStartMs
      const hitSilenceCut =
        this.hasSpeechInChunk &&
        elapsed >= this.options.minChunkMs &&
        this.silenceAccumMs >= this.options.silenceDurationMs
      const hitMaxDuration = elapsed >= this.options.maxChunkMs

      if ((hitSilenceCut || hitMaxDuration) && this.recorder?.state === 'recording') {
        this.recorder.stop()
      }
    }, this.options.frameIntervalMs)
  }

  async stop(): Promise<File> {
    this.isStopping = true
    if (this.monitorTimer) {
      clearInterval(this.monitorTimer)
      this.monitorTimer = null
    }

    if (this.recorder && this.recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        const prevOnStop = this.recorder!.onstop
        this.recorder!.onstop = (ev) => {
          prevOnStop?.call(this.recorder!, ev)
          resolve()
        }
        this.recorder!.stop()
      })
    }

    await this.cleanup()
    this.options.onStateChange?.('stopped')

    const combined = new Blob(this.allBlobs, { type: this.mimeType })
    const filename = `live-capture-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.webm`
    return new File([combined], filename, { type: this.mimeType })
  }

  private async cleanup(): Promise<void> {
    if (this.monitorTimer) {
      clearInterval(this.monitorTimer)
      this.monitorTimer = null
    }
    this.streams.forEach((s) => s.getTracks().forEach((t) => t.stop()))
    this.streams = []
    this.mixedStream = null
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      await this.audioCtx.close().catch(() => {})
    }
    this.audioCtx = null
    this.analyser = null
  }
}
