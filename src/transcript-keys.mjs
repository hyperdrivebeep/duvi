/** The 대본 line a key moves to: ↑/↓ one line (stopping at the ends), Home/End the first and last line; null for any other key. */
export function transcriptStep(key,index,count){
  if(!count)return null;
  switch(key){
    case 'ArrowUp':return Math.max(0,index-1);
    case 'ArrowDown':return Math.min(count-1,index+1);
    case 'Home':return 0;
    case 'End':return count-1;
    default:return null;
  }
}
/**
 * The 대본 list is one Tab stop (roving tabindex, 2026-12-22): Tab enters on the playing line, ↑, ↓, Home and End move between
 * lines, Enter or Space seeks (each line is a button), and one Tab leaves the list, so Tab still reveals the hidden
 * fullscreen controls from here. While focus stays in the list the line the learner moved to keeps the Tab stop.
 */
export function rovingTranscript(list){
  let stop=null,playing=null;
  function rove(line){
    if(line===stop)return;
    if(stop)stop.tabIndex=-1;
    stop=line;if(line)line.tabIndex=0;
  }
  const home=()=>playing??list.children[0]??null;
  const lineOf=node=>{while(node&&node.parentNode!==list)node=node.parentNode;return node;};
  list.addEventListener('keydown',event=>{
    const line=lineOf(event.target);
    if(!line||event.altKey||event.ctrlKey||event.metaKey)return;
    const lines=list.children,target=transcriptStep(event.key,Array.prototype.indexOf.call(lines,line),lines.length);
    if(target===null)return;
    event.preventDefault();
    const next=lines[target];rove(next);next.focus({preventScroll:true});next.scrollIntoView({block:'nearest'});
  });
  list.addEventListener('focusin',event=>{const line=lineOf(event.target);if(line)rove(line);});
  list.addEventListener('focusout',event=>{if(!list.contains(event.relatedTarget))rove(home());});
  return {
    /** The lines were rebuilt (a lecture or caption change): each new line starts out of the Tab order. */
    rebuilt(){stop=null;playing=null;for(const line of list.children)line.tabIndex=-1;rove(home());},
    /** The playing line (none before the first) takes the Tab stop unless focus is already in the list. */
    play(line){playing=line??null;if(!list.contains(document.activeElement))rove(home());},
  };
}
