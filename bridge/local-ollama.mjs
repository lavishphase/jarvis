const endpoint = 'http://127.0.0.1:11434/api/chat'
const persona = "You are JARVIS, a concise voice assistant. Match the user's language, including Hinglish. You can explain and draft text, but do not have tools to see, open, or change apps, files or websites. Do not claim to have performed any such actions."
const maxAnswerChars = 16_000
const maxLineChars = 262_144
const maxResponseBytes = 2_097_152

class OllamaFailure extends Error {}

function localModel(value) {
  const model = typeof value === 'string' ? value.trim() : ''
  if (!model || model.length > 128 ||
      !/^(?:[a-z0-9][a-z0-9_.-]*\/)?[a-z0-9][a-z0-9_.-]*(?::[a-z0-9][a-z0-9_.-]*)?$/i.test(model) ||
      /(?:^|[/:_.-])cloud(?:$|[/:_.-])/i.test(model)) {
    throw new OllamaFailure('Set JARVIS_OLLAMA_MODEL to an installed local Ollama model, not a cloud model.')
  }
  return model
}

function offlineMessages(history) {
  if (!Array.isArray(history) || history.length > 100) throw new OllamaFailure('The Ollama chat history is invalid or too long.')
  const messages = [{ role: 'system', content: persona }]
  let size = 0
  for (const item of history) {
    const { role, content } = item ?? {}
    if (!['user', 'assistant'].includes(role) || typeof content !== 'string' ||
        (size += content.length) > 128_000) throw new OllamaFailure('The Ollama chat history is invalid or too long.')
    messages.push({ role, content })
  }
  return messages
}

// This bridge contacts only the loopback daemon and never falls back to the
// cloud. Run the daemon with Ollama cloud features disabled (OLLAMA_NO_CLOUD=1)
// to prevent the daemon itself from sending requests off-device.
export function makeOllamaReply({ model, request = fetch, timeoutMs = 90_000, image } = {}) {
  return async (history, signal = new AbortController().signal, onDelta = () => {}) => {
    signal.throwIfAborted()
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
    let answer = ''
    let done = false
    let capped = false
    try {
      const messages=offlineMessages(history)
      if(image){
        if(!Buffer.isBuffer(image)||image.length>4000000||messages.at(-1)?.role!=='user')throw new OllamaFailure('Invalid local image.')
        messages.at(-1).images=[image.toString('base64')]
      }
      const response = await request(endpoint, {
        method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: localModel(model), messages, stream: true,
          options: { num_predict: 2048 } }),
        signal: deadline,
      })
      if (!response.ok) {
        try { await response.body?.cancel() } catch { /* ignored error body */ }
        if (response.status === 404) throw new OllamaFailure('Ollama model not found. Install the configured local model first.')
        throw new OllamaFailure('Ollama request failed (HTTP ' + response.status + ').')
      }
      if (!response.body) throw new OllamaFailure('Ollama returned no response body.')

      const decoder = new TextDecoder()
      let pending = ''
      let bytes = 0
      const complete = () => done || capped || answer.length >= maxAnswerChars
      const parse = (line) => {
        deadline.throwIfAborted()
        if (line.length > maxLineChars) throw new OllamaFailure('Ollama returned an oversized stream event.')
        if (!line.trim()) return
        let event
        try { event = JSON.parse(line) } catch { throw new OllamaFailure('Ollama returned malformed stream data.') }
        if (!event || typeof event !== 'object' || Array.isArray(event)) {
          throw new OllamaFailure('Ollama returned malformed stream data.')
        }
        if (event.error != null) throw new OllamaFailure('Ollama returned a stream error.')
        const content = event.message?.content
        if (typeof content === 'string' && content) {
          const space = maxAnswerChars - answer.length
          let delta = content.slice(0, space)
          if (content.length > space) {
            capped = true
            const last = delta.charCodeAt(delta.length - 1)
            if (last >= 0xd800 && last <= 0xdbff) delta = delta.slice(0, -1)
          }
          answer += delta
          if (delta) onDelta(delta)
        }
        if (event.done === true) done = true
      }
      for await (const chunk of response.body) {
        deadline.throwIfAborted()
        bytes += chunk.byteLength
        if (bytes > maxResponseBytes) throw new OllamaFailure('Ollama returned an oversized stream.')
        pending += decoder.decode(chunk, { stream: true })
        let newline
        while (!complete() && (newline = pending.indexOf('\n')) >= 0) {
          parse(pending.slice(0, newline))
          pending = pending.slice(newline + 1)
        }
        if (complete()) break
        if (pending.length > maxLineChars) throw new OllamaFailure('Ollama returned an oversized stream event.')
      }
      if (!complete()) parse(pending + decoder.decode())
      deadline.throwIfAborted()
      if (!answer.trim()) throw new OllamaFailure('Ollama did not return a visible answer.')
      if (!complete()) throw new OllamaFailure('Ollama stopped before completing its answer.')
      return { provider: 'Ollama', answer }
    } catch (error) {
      signal.throwIfAborted()
      if (deadline.aborted) throw new OllamaFailure('Ollama timed out. Try a smaller local model or a shorter request.')
      if (error instanceof OllamaFailure) throw error
      throw new OllamaFailure('Ollama connection interrupted. Check that the local Ollama daemon is running on port 11434.')
    }
  }
}
