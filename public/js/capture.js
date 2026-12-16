// A muted worklet branch copies the post-limiter signal without microphone access.
class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.block = new Float32Array(4096)
    this.used = 0
    this.finished = false
    this.port.onmessage = () => {
      this.finished = true
      this.port.postMessage(this.block.slice(0, this.used))
      this.port.postMessage(null)
    }
  }

  process(inputs) {
    if (this.finished) return false
    const channel = inputs[0][0]
    if (!channel) return true
    for (const sample of channel) {
      this.block[this.used++] = sample
      if (this.used === this.block.length) {
        this.port.postMessage(this.block)
        this.used = 0
      }
    }
    return true
  }
}
registerProcessor('grog-capture', CaptureProcessor)
