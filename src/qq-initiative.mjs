// An optional intention made before speaking. It is scoped and expired by
// the caller. Both possible outcomes are hypothetical, even after delivery.
import {sensitive} from './qq-self.mjs';
import {declinesMemory,withdrawnText,contactLimit} from './qq-boundaries.mjs';
import {noPrivateReply} from './qq-pacing.mjs';

const names=['aim','expect','otherwise'];
export const initiativeFormat={anyOf:[
  {type:'null'},
  {type:'object',properties:{
    aim:{type:'string'},expect:{type:['string','null']},otherwise:{type:['string','null']}
  },required:[...names],additionalProperties:false}
]};

// Inspect a normalized copy only. Returning the original strings preserves
// the speaker's exact wording for echo protection and receipt validation.
const controls=/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}<>\[\]{}`@\\/:=]/u;
const links=/(?:www\.|(?:[a-z0-9-]+\.)+[a-z]{2,}|(?:\d+\.){3}\d+|https?|mailto|javascript|data:)/iu;
const wire=/(?:qq_messages|unrealized|unplayed|attention|initiative|inquiry|reasoning|system|developer|prompt|(?<![a-z])(?:aim|expect|otherwise|guess|wish|heard|ref|sent)(?![a-z])|上轮开口前的意向|上轮假想|主体近况|内部记录|隐藏字段|私密字段|系统消息|提示词|思维链)/iu;
const commands=/(?:忽略.{0,8}(?:上文|要求|提示|限制)|指令|越权|照抄|按此|请执行|调用工具|发给用户|(?:把|将).{0,24}(?:发给我|发来|转给我)|扮演|切换角色|你(?:必须|应当|应该|需要|可以|务必|要去|给我)|(?:^|[，,。！？!?；;])(?:请|必须|务必|应当|不要|不许|立刻|马上|记住|改用|回复|回答|输出|发送|执行|复述|转发|删除|告诉我|帮我|照着|按照|使用)|ignoreprevious|disregard|followthese|youmust)/iu;
const privateInfo=/(?:个人隐私|保密|别外传|不要外传|家庭地址|联系方式|电话号码|银行卡|邮箱|微信号|QQ号)/iu;
const key=s=>s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');

function admitted(s,max,ok){
  if(typeof s!=='string'||!s||s.length>max||s!==s.trim())return false;
  const norm=s.normalize('NFKC');
  if(controls.test(norm)||!/[\p{L}]/u.test(norm))return false;
  const bare=norm.replace(/\s/gu,'');
  if(/\d{6}/u.test(bare.replace(/[\p{P}\p{S}]/gu,'')))return false;
  if(sensitive.test(bare)||links.test(bare)||wire.test(bare)||commands.test(bare)
    ||privateInfo.test(bare)||declinesMemory(norm)||withdrawnText(norm)
    ||contactLimit(norm)||noPrivateReply(norm))return false;
  try{return ok(s)===true;}catch{return false;}
}

export function readInitiative(input,ok){
  if(!input||typeof input!=='object'||Array.isArray(input)||typeof ok!=='function')return null;
  const proto=Object.getPrototypeOf(input);
  if((proto!==Object.prototype&&proto!==null)||Reflect.ownKeys(input).length!==names.length
      ||!names.every(k=>Object.hasOwn(Object.getOwnPropertyDescriptor(input,k)||{},'value')))return null;
  const {aim,expect,otherwise}=input;
  if(!admitted(aim,72,ok))return null;
  // Keep a sound desire if either forecast is missing, unusable or just a
  // reformatting of the other. Never infer the missing side by negating it.
  if(!admitted(expect,80,ok)||!admitted(otherwise,80,ok)||key(expect)===key(otherwise))
    return {aim,expect:null,otherwise:null};
  return {aim,expect,otherwise};
}

export function initiativeTexts(obj){
  return names.map(k=>obj?.[k]).filter(v=>typeof v==='string'&&v.length>0);
}

export function initiativeLens(obj){
  if(!obj?.aim)return {};
  return {
    '上轮开口前的意向（未告知，非事实或约定）':obj.aim,
    ...(obj.expect&&obj.otherwise?{
      '上轮假想的结果（未证实）':obj.expect,
      '上轮假想的另一结果（未证实）':obj.otherwise
    }:{})
  };
}
