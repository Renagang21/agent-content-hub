import { getPayload } from 'payload'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import config from '@/payload.config'
import { createDiscoveryMcp } from '@/mcp/discovery'
import { validAgentKey } from '@/mcp/keys'
import { readBoundedJson, RequestInputError } from '@/lib/http-input'

export const runtime='nodejs'
export const dynamic='force-dynamic'

function error(status:number,message:string) {
  return Response.json({jsonrpc:'2.0',error:{code:-32000,message},id:null},{status,headers:{'Cache-Control':'no-store'}})
}
// External deployments must explicitly set their HTTPS origin; dev can only use loopback.
function allowed(req:Request) {
  const configured=process.env.ACH_PUBLIC_ORIGIN
  const origin=req.headers.get('origin')
  const host=req.headers.get('host')
  if (configured) {
    try {
      const url=new URL(configured)
      return url.protocol==='https:' && url.origin===configured && host===url.host && (!origin || origin===url.origin)
    } catch { return false }
  }
  if (process.env.NODE_ENV==='production') return false
  return /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host || '') && (!origin || origin==='http://'+host)
}
export async function POST(req:Request) {
  if (!allowed(req)) return error(403,'Invalid origin or host')
  if (!/^Bearer ach_[0-9a-f]{64}$/.test(req.headers.get('authorization') || '')) return error(401,'Technical key required')
  let parsed:unknown
  try { parsed=await readBoundedJson(req,32768) } catch(e) {
    return e instanceof RequestInputError ? error(e.status,e.message) : error(400,'Invalid request')
  }
  if (!parsed || typeof parsed!=='object' || Array.isArray(parsed)) return error(400,'Single JSON-RPC object required')
  const payload=await getPayload({config})
  if (!(await validAgentKey(payload,req.headers.get('authorization')))) return error(401,'Invalid or expired key')
  const server=createDiscoveryMcp(payload)
  const transport=new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true})
  try {
    await server.connect(transport)
    // JSON responses complete before close; no persistent sessions or SSE streams.
    return await transport.handleRequest(req,{parsedBody:parsed})
  } finally { await server.close() }
}
export function GET() { return error(405,'POST only; stateless JSON transport') }
export function DELETE() { return error(405,'POST only; stateless JSON transport') }
