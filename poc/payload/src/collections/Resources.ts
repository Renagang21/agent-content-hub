import { APIError, type CollectionConfig } from 'payload'
import { isOperator, ownResource, providerId, resourceRead } from './access'

export const Resources: CollectionConfig = {
  slug: 'resources',
  admin: { useAsTitle: 'title' },
  access: {
    create: ({ req }) => isOperator(req.user) || Boolean(providerId(req.user)),
    read: resourceRead,
    update: ownResource,
    delete: ownResource,
  },
  hooks: {
    beforeValidate: [({ data, operation, req, originalDoc }) => {
      if (!data || isOperator(req.user) || !req.user) return data
      const own = providerId(req.user)
      if (!own) throw new APIError('No provider membership', 403)
      if (data.provider !== undefined && String(typeof data.provider === 'object' ? data.provider?.id : data.provider) !== String(own)) {
        throw new APIError('Cannot assign a resource to another provider', 403)
      }
      if (operation === 'create') data.provider = own
      if (operation === 'update' && String(typeof originalDoc.provider === 'object' ? originalDoc.provider?.id : originalDoc.provider) !== String(own)) {
        throw new APIError('Cannot modify another provider resource', 403)
      }
      return data
    }],
  },
  fields: [
    { name: 'provider', type: 'relationship', relationTo: 'providers', required: true },
    { name: 'title', type: 'text', required: true },
    { name: 'description', type: 'textarea', required: true },
    { name: 'type', type: 'select', required: true, options: ['article', 'document', 'video', 'image', 'dataset', 'api', 'other'] },
    { name: 'language', type: 'select', required: true, defaultValue: 'ko', options: ['ko', 'en', 'other'] },
    { name: 'sourceUrl', type: 'text', required: true, validate: (value: string | null | undefined) => {
      try { const url = new URL(value || ''); return url.protocol === 'https:' || url.protocol === 'http:' ? true : 'Use HTTP or HTTPS' }
      catch { return 'Enter a valid source URL' }
    } },
    { name: 'accessCondition', type: 'select', required: true, options: ['free', 'paid', 'members', 'inquiry', 'unknown'] },
    { name: 'status', type: 'select', required: true, defaultValue: 'draft', options: ['draft', 'published', 'withdrawn'] },
  ],
}
