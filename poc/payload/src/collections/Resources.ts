import { APIError, type CollectionConfig } from 'payload'
import { approvedProvider, isOperator, ownResource, providerId, resourceRead, resourceDelete, feedMetadataRead } from './access'

export const Resources: CollectionConfig = {
  slug: 'resources',
  admin: { useAsTitle: 'title' },
  access: {
    create: approvedProvider,
    read: resourceRead,
    update: ownResource,
    delete: resourceDelete,
  },
  hooks: {
    beforeValidate: [({ data, operation, req, originalDoc }) => {
      if (!data) return data
      const id = (value: unknown) => typeof value === 'object' && value !== null && 'id' in value ? value.id : value
      if (operation === 'update' && originalDoc.sourceFeed != null &&
        ((data.provider !== undefined && String(id(data.provider)) !== String(id(originalDoc.provider))) ||
          (data.sourceUrl !== undefined && data.sourceUrl !== originalDoc.sourceUrl))) {
        throw new APIError('Imported resource origin is immutable; withdraw the record instead',400)
      }
      if (isOperator(req.user) || !req.user) return data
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
    { name: 'title', type: 'text', required: true, maxLength:300 },
    { name: 'description', type: 'textarea', maxLength:2000, admin:{description:'Optional short description; title and original URL suffice.'} },
    { name: 'type', type: 'select', required: true, options: ['article', 'document', 'video', 'image', 'dataset', 'api', 'other'] },
    { name: 'language', type: 'select', required: true, defaultValue: 'ko', options: ['ko', 'en', 'other'] },
    { name: 'sourceUrl', type: 'text', required: true, validate: (value: string | null | undefined) => {
      try { const url = new URL(value || ''); return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password && (value || '').length <= 2048 ? true : 'Use HTTP or HTTPS without credentials' }
      catch { return 'Enter a valid source URL' }
    } },
    { name: 'accessCondition', type: 'select', required: true, options: ['free', 'paid', 'members', 'inquiry', 'unknown'] },
    {name:'sourcePublishedAt',type:'date'},
    {name:'sourceAuthor',type:'text',maxLength:150},
    {name:'sourceCategory',type:'text',maxLength:150},
    {name:'sourceFeed',type:'relationship',relationTo:'feed-sources',access:{create:()=>false,update:()=>false,read:feedMetadataRead},admin:{readOnly:true}},
    {name:'feedIdentity',type:'text',unique:true,access:{create:()=>false,update:()=>false,read:()=>false},admin:{hidden:true}},
    { name: 'status', type: 'select', required: true, defaultValue: 'draft', options: ['draft', 'published', 'withdrawn'] },
  ],
}
