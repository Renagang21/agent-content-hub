// The byte limit is enforced while reading, not after buffering the entire body.
export class RequestInputError extends Error {
  constructor(public readonly status: number, message: string) { super(message) }
}
export async function readBoundedJson(req: {headers:Headers;body?:ReadableStream<Uint8Array>|null}, maxBytes: number): Promise<unknown> {
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw new RequestInputError(415,'JSON required')
  const declared = req.headers.get('content-length')
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) throw new RequestInputError(413,'Request too large')
  if (!req.body) throw new RequestInputError(400,'JSON body required')
  const reader = req.body.getReader()
  const decoder = new TextDecoder('utf-8',{fatal:true})
  let text = '', bytes = 0
  try {
    while (true) {
      const {done,value} = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxBytes) {
        await reader.cancel().catch(()=>undefined)
        throw new RequestInputError(413,'Request too large')
      }
      text += decoder.decode(value,{stream:true})
    }
    text += decoder.decode()
    return JSON.parse(text)
  } catch (error) {
    if (error instanceof RequestInputError) throw error
    throw new RequestInputError(400,'Invalid JSON')
  } finally { reader.releaseLock() }
}
