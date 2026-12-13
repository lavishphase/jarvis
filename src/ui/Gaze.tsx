import { useEffect, useRef, useState } from 'react'

// Relative pupil movement in a fixed eye box. No identity checks or OS input.
export function Gaze() {
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const timer = useRef(0)
  const [pos, move] = useState([50, 50])
  const [active, start] = useState(false)
  const [note, report] = useState('')
  function stop() {
    clearInterval(timer.current)
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    start(false)
  }
  useEffect(() => () => stop(), [])
  async function begin() {
    try {
      const camera = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 },
        audio: false,
      })
      const v = video.current
      if (!v) {
        camera.getTracks().forEach((t) => t.stop())
        return
      }
      stream.current = camera
      v.srcObject = camera
      await v.play()
      if (!video.current) {
        stop()
        return
      }
      const c = document.createElement('canvas')
      c.width = 80
      c.height = 40
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      start(true)
      timer.current = window.setInterval(() => {
        if (!v.videoWidth || !v.videoHeight) return
        ctx.drawImage(
          v,
          0.4 * v.videoWidth,
          0.45 * v.videoHeight,
          0.2 * v.videoWidth,
          0.1 * v.videoHeight,
          0,
          0,
          80,
          40,
        )
        const data = ctx.getImageData(0, 0, 80, 40).data
        let x = 0,
          y = 0,
          total = 0,
          sum = 0
        for (let i = 0; i < data.length; i += 4) sum += data[i + 1]
        const threshold = (sum / 3200) * 0.68
        for (let i = 0; i < 3200; i++) {
          const w = Math.max(0, threshold - data[i * 4 + 1])
          x += w * (i % 80)
          y += w * Math.floor(i / 80)
          total += w
        }
        if (total < 150) {
          report('Low contrast. Move closer or improve lighting.')
          return
        }
        report('Tracking dark pixels in the guide box.')
        const clamp = (n: number) => Math.min(98, Math.max(2, n))
        move((last) => [
          last[0] * 0.6 + clamp(50 + (40 - x / total) * 3) * 0.4,
          last[1] * 0.6 + clamp(50 + (y / total - 20) * 5) * 0.4,
        ])
      }, 90)
    } catch {
      stop()
      report('Camera unavailable or permission denied.')
    }
  }
  return (
    <div>
      <p>
        Experimental eye pointer. Centre one eye inside the guide, keep your head still and look around. The
        dot only moves in this preview. Eyebrows, shadows and glasses affect tracking.
      </p>
      <div style={{ position: 'relative' }}>
        <video ref={video} playsInline muted style={{ width: '100%', transform: 'scaleX(-1)' }} />
        <div
          style={{
            position: 'absolute',
            left: '40%',
            top: '45%',
            width: '20%',
            height: '10%',
            border: '1px solid cyan',
          }}
        />
        <b style={{ position: 'absolute', left: pos[0] + '%', top: pos[1] + '%', color: '#ffde42' }}>●</b>
      </div>
      <button onClick={() => (active ? stop() : void begin())}>
        {active ? 'Stop camera' : 'Start camera'}
      </button>
      <p>{active ? note : note.startsWith('Camera') ? note : 'Camera off'}</p>
    </div>
  )
}
