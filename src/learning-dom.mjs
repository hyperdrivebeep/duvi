import {safeWebUrl} from './learning-model.mjs';
export function el(tag,className='',text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}
/** An element whose text shows each pair of single backticks as inline code. Only textContent and createElement are used, so
 *  markup-looking text stays text; an unpaired backtick stays as typed. */
export function codeText(tag,className,text){
  const node=el(tag,className);
  String(text).split(/`([^`\n]+)`/).forEach((part,i)=>{if(i%2)node.append(el('code','',part));else if(part)node.append(part);});
  return node;
}
export function button(text,action,className=''){const node=el('button',className,text);node.type='button';if(action)node.addEventListener('click',action);return node;}
export function link(text,url){const href=safeWebUrl(url);if(!href)return el('span','muted',text+' · 주소 확인 필요');const node=el('a','learning-link',text);node.href=href;node.target='_blank';node.rel='noopener noreferrer';return node;}
export function field(label,name,{value,options,rows=3,required=false}={}){
  const wrap=el('label','learning-field'),title=el('span','',label),input=el(options?'select':'textarea');input.name=name;input.required=required;
  if(options)for(const [key,text] of Object.entries(options)){const option=el('option','',text);option.value=key;input.append(option);}else{input.rows=rows;input.maxLength=name==='title'?300:12000;}
  input.value=value??(options?Object.keys(options)[0]:'');wrap.append(title,input);return {wrap,input};
}
export function download(name,text,type='text/plain;charset=utf-8'){const url=URL.createObjectURL(new Blob([text],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
/**
 * A status notice: a finished action reads as done (✓, body ink); anything else keeps the notice colour errors use. The
 * node's other classes stay. A notice written later without tell (an error, a hint) drops the done look by itself.
 */
export function tell(node,text,{done=false}={}){
  node.textContent=done?`✓ ${text}`:text;
  const rest=String(node.className||'').split(/\s+/).filter(name=>name&&name!=='notice'&&name!=='notice-done');
  node.className=['notice',...(done?['notice-done']:[]),...rest].join(' ');
  if(done&&typeof MutationObserver==='function'&&!node.doneWatch){
    node.doneWatch=new MutationObserver(()=>{if(!node.textContent.startsWith('✓ '))node.classList.remove('notice-done');});
    node.doneWatch.observe(node,{childList:true,characterData:true,subtree:true});
  }
}
export function describe(value){return typeof value==='string'?value:JSON.stringify(value,null,2);}
const CONTROL=/^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/;
const focusKey=node=>[node.tagName,node.name||'',node.type==='radio'?node.value:'',node.textContent.trim()].join('|');
/**
 * Runs a render that replaces a region's children without dropping keyboard focus to the page body: focus returns to the same
 * control when the render draws it again (same tag, name, radio value and text), otherwise to fallback() (made focusable).
 */
export function keepFocus(region,render,fallback){
  const active=document.activeElement,inside=!!active&&active!==region&&region.contains(active),key=inside&&focusKey(active);
  render();
  if(!inside||region.contains(active))return;
  const target=[...region.querySelectorAll('button,input,select,textarea,a')].find(node=>focusKey(node)===key)||fallback();
  if(!target)return;
  if(!CONTROL.test(target.tagName))target.tabIndex=-1;
  target.focus();
}
export async function busy(node,action){node.disabled=true;try{return await action();}finally{node.disabled=false;}}
