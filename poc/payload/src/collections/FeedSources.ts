import { APIError, type CollectionConfig } from 'payload'
import { approvedProvider, isOperator, operatorField, ownResource, providerId } from './access'
import { articleOrigin, feedUrl } from '../lib/feeds/urls'

const idOf = (value: unknown) => typeof value === 'object' && value !== null && 'id' in value ? value.id : value
const immutable = () => false
export const FeedSources: CollectionConfig = {
  slug:'feed-sources',
  labels:{singular:'기사 자동 연동',plural:'기사 자동 연동'},
  admin:{useAsTitle:'feedUrl', description:'신문사가 제공에 동의한 RSS 2.0 주소를 등록합니다. 운영자 승인 후 수집하며 동의를 해제하면 연동 기사 정보가 비공개됩니다.'},
  access:{
    create:approvedProvider,
    read:ownResource,
    update:ownResource,
    delete:()=>false,
  },
  hooks:{
    beforeValidate:[async ({data,operation,req})=>{
      if (!data || operation !== 'create') return data
      const member = providerId(req.user)
      if (!isOperator(req.user)) {
        if (!member || (data.provider !== undefined && String(idOf(data.provider)) !== String(member))) throw new APIError('Cannot assign another provider',403)
        data.provider=member
      }
      const provider = await req.payload.findByID({collection:'providers',id:Number(idOf(data.provider)),depth:0,overrideAccess:false,req})
      if (provider.status !== 'approved') throw new APIError('Provider approval required',403)
      if (data.consent !== true) throw new APIError('Publisher authorization required',400)
      try {
        data.feedUrl=feedUrl(String(data.feedUrl)).href
        data.articleOrigin=articleOrigin(provider.officialUrl)
      } catch { throw new APIError('Use a valid public HTTPS RSS feed and publisher website',400) }
      return data
    }],
  },
  fields:[
    {name:'provider',label:'콘텐츠 사업자',type:'relationship',relationTo:'providers',required:true,defaultValue:({user})=>providerId(user),filterOptions:({user})=>!user||isOperator(user)?true:providerId(user)?{id:{equals:providerId(user)}}:false,access:{update:immutable}},
    {name:'feedUrl',label:'RSS 주소',type:'text',required:true,maxLength:2048,access:{update:immutable},admin:{description:'운영자가 실제 주소 및 신문사 제공 권한을 확인한 뒤 승인합니다. 인증정보 포함 금지.'}},
    {name:'articleOrigin',label:'기사 원문 도메인',type:'text',access:{update:immutable},admin:{readOnly:true,description:'등록된 공식 홈페이지에서 자동 지정됩니다. 이 출처의 기사 주소만 등록합니다.'}},
    {name:'consent',label:'기사 정보 제공 동의',type:'checkbox',required:true,defaultValue:false,admin:{description:'RSS를 조회하고 허용된 기사 정보를 제공하는 데 동의합니다. 동의를 해제하면 연동을 중단하고 기사를 숨깁니다.'}},
    {name:'publishAutomatically',label:'신규 기사 자동 공개',type:'checkbox',defaultValue:false,access:{update:immutable},admin:{description:'선택하고 승인된 경우 신규 기사가 자동 공개됩니다. 미선택 시 초안으로 등록됩니다.'}},
    {name:'allowShortDescription',label:'짧은 기사 설명 제공 동의',type:'checkbox',defaultValue:false,access:{update:immutable},admin:{description:'RSS에 원문이 아닌 별도 요약문을 제공할 권한이 있을 때만 선택합니다.'}},
    {name:'defaultAccessCondition',label:'기본 기사 이용 조건',type:'select',required:true,defaultValue:'unknown',options:['free','paid','members','inquiry','unknown'],access:{update:immutable}},
    {name:'language',label:'기사 언어',type:'select',required:true,defaultValue:'ko',options:['ko','en','other'],access:{update:immutable}},
    {name:'status',label:'연동 승인 상태',type:'select',required:true,defaultValue:'pending',options:['pending','approved','disabled'],access:{create:operatorField,update:operatorField}},
    {name:'lastSyncedAt',label:'최근 연동 시간',type:'date',access:{create:()=>false,update:()=>false},admin:{readOnly:true}},
  ],
}
