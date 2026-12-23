import type { CollectionConfig } from 'payload'
import { operatorOnly } from './access'

// Technical credentials are NOT Payload users/auth records; their hashes cannot act as login credentials.
export const AgentKeys: CollectionConfig = {
  slug:'agent-keys',
  admin:{useAsTitle:'label',group:'Agent discovery',description:'Issue keys via the operator endpoint. Disable a key to revoke it.'},
  access:{create:()=>false,read:operatorOnly,update:operatorOnly,delete:operatorOnly},
  fields:[
    {name:'label',type:'text',required:true,maxLength:100},
    {name:'digest',type:'text',required:true,unique:true,index:true,hidden:true,
      access:{read:()=>false,create:()=>false,update:()=>false}},
    {name:'enabled',type:'checkbox',defaultValue:true,required:true},
    {name:'expiresAt',type:'date',required:true,access:{update:()=>false}},
  ],
}
