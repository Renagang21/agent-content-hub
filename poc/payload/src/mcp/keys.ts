import { createHmac, randomBytes } from 'node:crypto'
import type { Endpoint, Payload } from 'payload'
import { z } from 'zod'
import { isOperator } from '../collections/access'
import { readBoundedJson, RequestInputError } from '../lib/http-input'

const schema = z.object({label:z.string().trim().min(1).max(100),days:z.number().int().min(1).max(365).default(90)}).strict()
const index = (payload:Payload,key:string) => createHmac('sha256',payload.secret).update(key).digest('hex')

export async function issueAgentKey(payload:Payload,user:unknown,input:unknown) {
  if (!isOperator(user)) throw new RequestInputError(403,'Operator required')
  const {label,days} = schema.parse(input)
  const token = 'ach_' + randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now()+days*86400000).toISOString()
  const record = await payload.create({collection:'agent-keys',data:{label,digest:index(payload,token),enabled:true,expiresAt},overrideAccess:true})
  return {id:record.id,label,expiresAt,token}
}
export async function validAgentKey(payload:Payload,authorization:string|null) {
  const key = /^Bearer (ach_[0-9a-f]{64})$/.exec(authorization || '')?.[1]
  if (!key) return false
  const {totalDocs} = await payload.count({collection:'agent-keys',overrideAccess:true,
    where:{and:[{digest:{equals:index(payload,key)}},{enabled:{equals:true}},{expiresAt:{greater_than:new Date().toISOString()}}]}})
  return totalDocs===1
}
export const agentKeyIssueEndpoint: Endpoint = {
  path:'/agent-key-issue',method:'post',
  handler:async req=>{
    if (!isOperator(req.user)) return Response.json({error:'Operator required'},{status:403})
    try {
      const data=await readBoundedJson(req,2048)
      const key=await issueAgentKey(req.payload,req.user,data)
      return Response.json(key,{status:201,headers:{'Cache-Control':'no-store'}})
    } catch(error) {
      if(error instanceof RequestInputError) return Response.json({error:error.message},{status:error.status})
      if(error instanceof z.ZodError) return Response.json({error:'Invalid key label or expiry'},{status:400})
      return Response.json({error:'Key creation failed'},{status:500})
    }
  },
}
