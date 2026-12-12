import { Icon } from './icons/Icon.tsx'
import { searchOpen, searchClear } from './icons/controls.tsx'
import {useEffect,useId,useRef,useState} from 'react'
import type {MouseEvent,ReactNode} from 'react'
import {ContentError,EmptyState} from './common-ui/ContentFeedback.tsx'
import {FeedbackIcon} from './common-ui/FeedbackIcon.tsx'
import {LoadingSkeleton} from './LoadingSkeleton.tsx'
import styles from '../features/workout-online/PublicCatalog.module.css'
import filterStyles from './common-ui/FilterTags.module.css'
import searchStyles from './SearchList.module.css'
import {useExerciseDetails} from './search-detail-context.ts'
export type SearchTags={label:string;hideLabel?:boolean;options:{id:string;name:string}[];selected:string;onSelect:(id:string)=>void}
export type SearchOption={id:string;name:string;description:string;icon?:ReactNode;exerciseId?:string}
export type SearchScopeControl={options:{id:string;name:string}[];value:string;disabled?:boolean;onOpen:()=>void;onChange:(id:string)=>void}
export function SearchResults({options,onSelect,onDetail,onEndReached,disabled=false,pending=false,label='검색 결과'}:{onDetail?:(id:string,event:MouseEvent<HTMLButtonElement>)=>void;onEndReached?:()=>void;options:SearchOption[];onSelect:(id:string,event:MouseEvent<HTMLButtonElement>)=>void;disabled?:boolean;pending?:boolean;label?:string}){
 const detail=useExerciseDetails()
 return <ul role="list" aria-label={label} className={styles.results+' '+searchStyles.results} onScroll={onEndReached && (event => {
  const list=event.currentTarget
  if(list.scrollHeight-list.scrollTop-list.clientHeight<=12)onEndReached()
 })}>{options.map(o=><li key={o.id}>
  <button type="button" className={styles.result} disabled={disabled||pending} data-button-pending={!disabled&&pending||undefined} onClick={e=>onSelect(o.id,e)}>{o.icon}<span className={styles.resultText}><strong>{o.name}</strong><small className="muted">{o.description}</small></span></button>
  {o.exerciseId&&<button type="button" className={searchStyles.detail} aria-label={o.name+' 상세 보기'} disabled={disabled||pending||!detail&&!onDetail} data-button-pending={!disabled&&pending&&!!(detail||onDetail)||undefined} onClick={e=>onDetail?onDetail(o.id,e):detail?.(o,e.currentTarget)}><span aria-hidden="true">›</span></button>}
 </li>)}</ul>
}
export function SearchList({scopes=[],scope='exercise',onScope,renderScope,tags,onDetail,query,onQuery,options,onSelect,selected,onClear,disabled,issue,emptyTitle='검색 결과가 없어요',emptyConfirmed=true,loading=false,resultsPending=false,resultsFooter,onEndReached,onCloseSearch,clearClosesSearch=false,showQueryClear=false,onSearchOpenChange,autoFocus=false,defaultOpen=false,closeOnSelect=true,closeOnOutside=true,resultsLabel='검색 결과',persistent=false,filterAction,renderResults,label='이름 검색'}:{
 scopes?:{id:string;name:string}[];scope?:string;onScope?:(value:string)=>void;renderScope?:(control:SearchScopeControl)=>ReactNode;tags?:SearchTags;onDetail?:(id:string,event:MouseEvent<HTMLButtonElement>)=>void;query:string;onQuery:(value:string)=>void;options:SearchOption[];onSelect:(id:string,event:MouseEvent<HTMLButtonElement>)=>void;selected?:string;onClear:()=>void;disabled?:boolean;issue?:string;emptyTitle?:string;emptyConfirmed?:boolean;loading?:boolean;resultsPending?:boolean;resultsFooter?:ReactNode;onEndReached?:()=>void;onCloseSearch?:()=>void;clearClosesSearch?:boolean;showQueryClear?:boolean;onSearchOpenChange?:(open:boolean)=>void;autoFocus?:boolean;defaultOpen?:boolean;closeOnSelect?:boolean;closeOnOutside?:boolean;resultsLabel?:string;persistent?:boolean;filterAction?:ReactNode;renderResults?:()=>ReactNode;label?:string
}){
 const [phase,setPhase]=useState<'IDLE'|'EDITING'|'SELECTED'>(()=>autoFocus||defaultOpen?'EDITING':selected?'SELECTED':'IDLE')
 const input=useRef<HTMLInputElement>(null)
 const expands=scopes.length>1
 const mode=phase==='SELECTED'&&!selected?'IDLE':phase,open=persistent||mode==='EDITING',id=useId(),region=useRef<HTMLDivElement>(null)
 const canClearQuery=showQueryClear&&open&&!!query
 const changeQuery=(value:string)=>{setPhase('EDITING');onQuery(value)}
 useEffect(()=>{onSearchOpenChange?.(open)},[open,onSearchOpenChange])
 const edit=()=>{if(mode!=='EDITING')onQuery(selected??query);setPhase('EDITING')}
 const close=()=>{setPhase(selected?'SELECTED':'IDLE');onCloseSearch?.()}
 const openScope=()=>setPhase('EDITING')
 const changeScope=(value:string)=>{onScope?.(value);openScope()}
 useEffect(() => {
  if (!open || !expands && (persistent || !closeOnOutside)) return
  const pointerDown = (event: PointerEvent) => {
   if (!(event.target instanceof Node) || !region.current?.getClientRects().length) return
   if (expands) {
    if (document.activeElement === input.current && !input.current?.parentElement?.contains(event.target)) input.current?.blur()
    return
   }
   if (!region.current.contains(event.target)) { setPhase(selected ? 'SELECTED' : 'IDLE'); onCloseSearch?.() }
  }
  document.addEventListener('pointerdown', pointerDown)
  return () => document.removeEventListener('pointerdown', pointerDown)
 }, [expands, persistent, open, closeOnOutside, selected, onCloseSearch])
 const retainedQuery=clearClosesSearch&&mode==='IDLE'&&!!query
 const action=()=>{
  if(mode==='SELECTED'||retainedQuery||mode==='EDITING'&&(!query||clearClosesSearch)){onClear();setPhase('IDLE');input.current?.blur();return}
  if(mode==='EDITING'){onQuery('');region.current?.querySelector('input')?.focus();return}
  edit();region.current?.querySelector('input')?.focus()
 }
 const actionLabel=mode==='SELECTED'||retainedQuery?'선택 해제':mode==='EDITING'?query&&!clearClosesSearch?'검색어 지우기':'검색 닫기':'검색 목록 열기'
 return <div className={'record-search '+searchStyles.search} data-search-state={mode} aria-busy={open && resultsPending && !issue || undefined} data-persistent={persistent||undefined} ref={region} onKeyDown={e=>{
  if(e.nativeEvent.isComposing)return
  if(e.key==='Escape'&&!persistent){e.preventDefault();close();region.current?.querySelector<HTMLButtonElement>('.search-disclosure')?.focus()}
  if(e.key==='Enter'&&e.target instanceof HTMLInputElement)e.preventDefault()
  if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
   const buttons=[...(region.current?.querySelectorAll<HTMLButtonElement>('li button:not(:disabled)')??[])],at=buttons.indexOf(document.activeElement as HTMLButtonElement)
   if(!buttons.length||at<0&&['Home','End'].includes(e.key))return
   e.preventDefault();buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(at+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus()
  }
 }}>
  <div className={'record-search-inputs '+searchStyles.controls} data-expandable={expands||undefined} data-expanded={!expands||undefined}>
   {expands&&(renderScope
    ?<div className={searchStyles.scope}>{renderScope({options:scopes,value:scope,disabled,onOpen:openScope,onChange:changeScope})}</div>
    :<label className={searchStyles.scope}><span className="sr-only">검색 범위</span><select aria-label="검색 범위" value={scope} disabled={disabled} onFocus={openScope} onPointerDown={openScope} onChange={e=>changeScope(e.target.value)}>{scopes.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>)}
   <div className={'search-input-wrap'+(canClearQuery?' '+searchStyles.queryWithClear:'')}>
    <label htmlFor={id}><span className="sr-only">{label}</span><input ref={input} id={id} type={clearClosesSearch?'text':'search'} inputMode={clearClosesSearch?'search':undefined} placeholder={label} autoComplete="off" autoFocus={autoFocus} value={mode==='SELECTED'?selected??query:query} disabled={disabled} onFocus={edit} onPointerDown={edit} onClick={edit} onChange={e=>changeQuery(e.target.value)}/></label>
    {canClearQuery&&<button type="button" className={'quiet '+searchStyles.queryClear} disabled={disabled} aria-label="검색어 삭제" onPointerDown={e=>e.preventDefault()} onClick={()=>{changeQuery('');region.current?.querySelector('input')?.focus()}}>
      <Icon icon={searchClear} />
    </button>}
   </div>
   {!persistent&&<button type="button" className={'quiet search-disclosure '+searchStyles.disclosure} disabled={disabled} aria-label={actionLabel} aria-expanded={open} onPointerDown={e=>{e.preventDefault();e.currentTarget.blur()}} onClick={action}>
    <Icon icon={mode==='IDLE'&&!retainedQuery ? searchOpen : searchClear} />
   </button>}
  </div>
  {tags&&open&&<div className={styles.filters}>{!tags.hideLabel&&<p className={styles.filterLabel}>{tags.label}</p>}<div className={filterAction ? searchStyles.filterBar : undefined}><div className={`${filterStyles.strip} ${styles.filterStrip}`} role="group" aria-label={tags.label+' 필터'}>{tags.options.map(tag=><button type="button" key={tag.id} disabled={disabled} aria-pressed={tags.selected===tag.id} onClick={()=>{tags.onSelect(tag.id);setPhase('EDITING')}}><span>{tag.name}</span></button>)}</div>{filterAction}</div></div>}
  {open&&<>{options.length>0 && (renderResults ? renderResults() : <SearchResults onDetail={onDetail} onEndReached={onEndReached} options={options} label={resultsLabel} disabled={disabled} pending={resultsPending} onSelect={(id,event)=>{
    if(closeOnSelect)region.current?.querySelector('input')?.blur()
    onSelect(id,event)
    if(closeOnSelect)setPhase('SELECTED')
  }}/>)} {!options.length && (issue ? <ContentError embedded title={issue} /> : loading ? !resultsPending && <LoadingSkeleton layout="row" label="검색 목록을 불러오고 있어요." /> : emptyConfirmed && <EmptyState embedded icon={<FeedbackIcon name="search" size={24} />} title={emptyTitle} />)}{resultsFooter}</>}
 </div>
}
