import type { Endpoint, Payload } from 'payload'
import { z } from 'zod'

export const registrationSchema = z.object({
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().min(5).max(2000),
  officialUrl: z.string().trim().max(2048).url().refine(value => {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  }, 'Use an HTTPS website without credentials'),
  category: z.enum(['news','education','media','other']),
  email: z.string().trim().email().max(254).transform(v => v.toLowerCase()),
  password: z.string().min(12).max(128),
}).strict()

export async function registerProvider(payload: Payload, input: unknown) {
  const { email, password, ...business } = registrationSchema.parse(input)
  const transactionID = await payload.db.beginTransaction()
  if (transactionID == null) throw new Error('Database transaction unavailable')
  const req = { transactionID }
  try {
    // Escalation is narrowly scoped to validated onboarding: caller cannot set role, owner or approval.
    const provider = await payload.create({ collection:'providers', data:{ ...business, status:'pending' }, overrideAccess:true, req })
    await payload.create({ collection:'users', data:{email,password,role:'provider',provider:provider.id}, overrideAccess:true, req })
    await payload.db.commitTransaction(transactionID)
    return { status:'pending' as const }
  } catch (error) {
    await payload.db.rollbackTransaction(transactionID)
    throw error
  }
}

export const registrationEndpoint: Endpoint = {
  path:'/provider-registration', method:'post',
  handler: async req => {
    if (!req.headers.get('content-type')?.startsWith('application/json')) return Response.json({ error:'JSON required' },{status:415})
    if (Number(req.headers.get('content-length')) > 16000) return Response.json({error:'Request too large'},{status:413})
    let parsed: unknown
    try {
      const body = await req.text?.()
      if (!body || body.length > 16000) return Response.json({error:'Invalid request size'},{status:400})
      parsed = JSON.parse(body)
    } catch { return Response.json({error:'Invalid JSON'},{status:400}) }
    const result = registrationSchema.safeParse(parsed)
    if (!result.success) return Response.json({error:'Check application fields and password requirements'},{status:400})
    try {
      // Do not return credentials, user details or database error messages.
      await registerProvider(req.payload, result.data)
      return Response.json({status:'pending'},{status:201})
    } catch {
      return Response.json({error:'Application could not be processed. Please contact the operator if the problem persists.'},{status:409})
    }
  },
}
