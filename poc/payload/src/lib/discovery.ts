import type { Payload, Where } from 'payload'
import { z } from 'zod'

const text = z.string().trim().max(150).optional()
const id = z.coerce.number().int().positive().max(2147483647)
const pageFields = {
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}
export const providerSearchSchema = z.object({
  q: text, category: z.enum(['news', 'education', 'media', 'other']).optional(), ...pageFields,
}).strict()
export const resourceSearchSchema = z.object({
  q: text, providerId: id.optional(),
  type: z.enum(['article','document','video','image','dataset','api','other']).optional(),
  language: z.enum(['ko','en','other']).optional(),
  accessCondition: z.enum(['free','paid','members','inquiry','unknown']).optional(),
  ...pageFields,
}).strict()
export const detailSchema = z.object({ id }).strict()

// Public DTOs: deliberately never pass the caller's identity or raw where/select/depth.
export async function searchProviders(payload: Payload, input: unknown = {}) {
  const filters = providerSearchSchema.parse(input)
  const and: Where[] = [{ status: { equals: 'approved' } }]
  if (filters.q) and.push({ or: [{ name: { like: filters.q } }, { description: { like: filters.q } }] })
  if (filters.category) and.push({ category: { equals: filters.category } })
  const result = await payload.find({ collection:'providers', where:{ and }, depth:0,
    overrideAccess:false, page:filters.page, limit:filters.limit, sort:'id' })
  return { items: result.docs.map(p => ({ id:p.id, name:p.name, description:p.description, category:p.category, officialUrl:p.officialUrl })),
    page:result.page, total:result.totalDocs, totalPages:result.totalPages }
}
export async function searchResources(payload: Payload, input: unknown = {}) {
  const filters = resourceSearchSchema.parse(input)
  // Access callback additionally gates imported articles on private feed consent/status.
  // Do not place private relationship fields in caller-queryable filters.
  const and: Where[] = [{ status: { equals:'published' } }, { 'provider.status': { equals:'approved' } }]
  if (filters.q) and.push({ or: [{ title: { like: filters.q } }, { description: { like: filters.q } }] })
  if (filters.providerId) and.push({ provider:{ equals:filters.providerId } })
  if (filters.type) and.push({ type:{ equals:filters.type } })
  if (filters.language) and.push({ language:{ equals:filters.language } })
  if (filters.accessCondition) and.push({ accessCondition:{ equals:filters.accessCondition } })
  // Newest registration first; RSS sync inserts each batch oldest-first to match.
  const result = await payload.find({ collection:'resources', where:{ and }, depth:1,
    overrideAccess:false, page:filters.page, limit:filters.limit, sort:'-id' })
  return { items: result.docs.flatMap(r => typeof r.provider === 'object' && r.provider?.status === 'approved' ? [{
    id:r.id, title:r.title, description:r.description ?? null, type:r.type, language:r.language,
    sourcePublishedAt:r.sourcePublishedAt ?? null, sourceAuthor:r.sourceAuthor ?? null, sourceCategory:r.sourceCategory ?? null,
    accessCondition:r.accessCondition, sourceUrl:r.sourceUrl,
    provider:{ id:r.provider.id, name:r.provider.name, officialUrl:r.provider.officialUrl },
  }] : []), page:result.page,total:result.totalDocs,totalPages:result.totalPages }
}
export async function getPublicProvider(payload: Payload, input: unknown) {
  const { id } = detailSchema.parse(input)
  const r = await payload.find({ collection:'providers', where:{and:[{id:{equals:id}},{status:{equals:'approved'}}]},depth:0,limit:1,overrideAccess:false })
  const p = r.docs[0]
  return p ? { id:p.id, name:p.name, description:p.description, category:p.category, officialUrl:p.officialUrl } : null
}
export async function getPublicResource(payload: Payload, input: unknown) {
  const { id } = detailSchema.parse(input)
  const r = await payload.find({ collection:'resources', where:{and:[{id:{equals:id}},{status:{equals:'published'}},{'provider.status':{equals:'approved'}}]},depth:1,limit:1,overrideAccess:false })
  const item = r.docs[0]
  if (!item || typeof item.provider !== 'object' || item.provider.status !== 'approved') return null
  return { id:item.id, title:item.title, description:item.description ?? null, type:item.type, language:item.language,
    sourcePublishedAt:item.sourcePublishedAt ?? null, sourceAuthor:item.sourceAuthor ?? null, sourceCategory:item.sourceCategory ?? null,
    accessCondition:item.accessCondition, sourceUrl:item.sourceUrl,
    provider:{id:item.provider.id,name:item.provider.name,officialUrl:item.provider.officialUrl} }
}
