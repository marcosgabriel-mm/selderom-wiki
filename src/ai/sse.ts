export interface SseEvent {
  event?: string;
  data: string;
}

/** Lê um corpo text/event-stream e devolve cada evento. Ignora comentários (": ..."). */
export async function* readSse(res: Response): AsyncGenerator<SseEvent> {
  if (!res.body) return;
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let event: string | undefined;
  let data: string[] = [];

  const flush = (): SseEvent | null => {
    if (!data.length) {
      event = undefined;
      return null;
    }
    const out = { event, data: data.join('\n') };
    event = undefined;
    data = [];
    return out;
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf('\n')) >= 0) {
        let line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        if (line.endsWith('\r')) line = line.slice(0, -1);
        if (line === '') {
          const ev = flush();
          if (ev) yield ev;
        } else if (line.startsWith(':')) {
          /* comentário/keep-alive */
        } else if (line.startsWith('event:')) {
          event = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          data.push(line.slice(5).replace(/^ /, ''));
        }
      }
    }
    buf += dec.decode();
    if (buf.trim()) {
      if (buf.startsWith('data:')) data.push(buf.slice(5).replace(/^ /, ''));
    }
    const ev = flush();
    if (ev) yield ev;
  } finally {
    reader.releaseLock();
  }
}
