import type { Access, FieldAccess, Where } from 'payload'

type Actor = { collection?: string; id: number | string; role?: string; provider?: number | string | { id: number | string } | null }
export const actor = (user: unknown) => {
  const candidate = user as Actor | null | undefined
  return candidate?.collection === 'users' ? candidate : null
}
export const providerId = (user: unknown) => {
  const value = actor(user)?.provider
  return typeof value === 'object' && value !== null ? value.id : value
}
export const isOperator = (user: unknown) => actor(user)?.role === 'operator'

export const operatorOnly: Access = ({ req }) => isOperator(req.user)
export const operatorField: FieldAccess = ({ req }) => isOperator(req.user)
export const ownAccount: Access = ({ req }) =>
  isOperator(req.user) ? true : actor(req.user) ? { id: { equals: actor(req.user)?.id } } : false

export const providerRead: Access = ({ req }) => {
  if (isOperator(req.user)) return true
  const id = providerId(req.user)
  const approved: Where = { status: { equals: 'approved' } }
  const owned: Where = { id: { equals: id } }
  return id ? { or: [approved, owned] } : approved
}
export const ownProvider: Access = ({ req }) => {
  if (isOperator(req.user)) return true
  const id = providerId(req.user)
  return id ? { id: { equals: id } } : false
}
export const approvedProvider: Access = async ({ req }) => {
  if (isOperator(req.user)) return true
  const id = providerId(req.user)
  if (!id) return false
  const provider = await req.payload.find({ collection:'providers', where:{and:[{id:{equals:id}},{status:{equals:'approved'}}]}, limit:1, depth:0, overrideAccess:false, req })
  return provider.totalDocs === 1
}
export const ownResource: Access = async ({ req }) => {
  if (isOperator(req.user)) return true
  const id = providerId(req.user)
  return id && await approvedProvider({req}) ? { provider: { equals: id } } : false
}
export const resourceRead: Access = ({ req }) => {
  if (isOperator(req.user)) return true
  const publicResource = publicResourceWhere()
  const id = providerId(req.user)
  const owned: Where = { provider: { equals: id } }
  return id ? { or: [publicResource, owned] } : publicResource
}

// The feed consent/status is a public visibility gate, not merely a sync switch.
export function publicResourceWhere(): Where {
  return {and:[{status:{equals:'published'}},{'provider.status':{equals:'approved'}},
    {or:[{sourceFeed:{exists:false}},{and:[{'sourceFeed.status':{equals:'approved'}},{'sourceFeed.consent':{equals:true}}]}]}]}
}
export const resourceDelete: Access = async args => {
  const allowed = await ownResource(args)
  if (!allowed) return false
  const manual: Where = {sourceFeed:{exists:false}}
  return allowed === true ? manual : {and:[allowed,manual]}
}
// Technical import identifiers must not travel to anonymous discovery.
export const feedMetadataRead: FieldAccess = ({req,doc}) => {
  if (isOperator(req.user)) return true
  const p = doc?.provider
  return Boolean(providerId(req.user) && String(typeof p === 'object' ? p?.id : p) === String(providerId(req.user)))
}
