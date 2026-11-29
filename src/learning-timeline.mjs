import {button} from './learning-dom.mjs';
import {formatTime} from './learning-model.mjs';
import {timelineMarkers} from './learning-stream-model.mjs';

/** One native seek slider and the lecture's question buttons, sharing a full-duration scale. */
export class PlaybackTimeline{
  constructor({range,marks,clock,seek,jump}){
    Object.assign(this,{range,marks,clock,jump});this.items=[];this.duration=0;this.markerKey='';
    range.addEventListener('input',()=>{
      if(range.disabled)return;
      this.paintTime();seek(Number(range.value));
    });
    range.addEventListener('keydown',event=>{
      const delta={ArrowLeft:-5,ArrowDown:-5,ArrowRight:5,ArrowUp:5}[event.key];
      if(range.disabled||!delta||event.altKey||event.ctrlKey||event.metaKey)return;
      event.preventDefault();
      range.value=String(Math.max(0,Math.min(this.duration,Number(range.value)+delta)));
      this.paintTime();seek(Number(range.value));
    });
  }
  setMarkers(items){
    this.items=items;this.paintMarkers();
  }
  update({duration,seconds,ready}){
    if(!Number.isFinite(duration)||duration<0)duration=0;
    const disabled=!ready||duration===0;
    if(duration!==this.duration||disabled!==this.range.disabled){
      this.duration=duration;
      this.range.max=String(duration);
      this.range.disabled=disabled;
      this.paintMarkers();
    }
    if(disabled||!this.range.matches(':active'))this.range.value=String(Math.min(duration,Math.max(0,seconds)));
    this.paintTime();
  }
  paintMarkers(){
    const disabled=this.range.disabled,markers=timelineMarkers(this.items,this.duration);
    const markerKey=JSON.stringify(markers);
    // Rebuild only when markers change, so a focused marker keeps focus while the video plays.
    if(markerKey!==this.markerKey){
      this.markerKey=markerKey;
      this.marks.replaceChildren(...markers.map(marker=>{
        const node=button('',()=>{if(!this.range.disabled)this.jump(marker.seconds);},`timeline-marker${marker.filled?' filled':''}`);
        node.style.left=`${marker.left*100}%`;node.setAttribute('aria-label',`${marker.label} · 이 장면으로 이동하고 멈춤`);node.title=marker.label;return node;
      }));
    }
    for(const marker of this.marks.children)marker.disabled=disabled;
  }
  paintTime(){
    const seconds=Number(this.range.value)||0;
    const time=`${formatTime(seconds)} / ${formatTime(this.duration)}`;
    if(this.clock.textContent!==time){
      this.clock.textContent=time;
      this.range.setAttribute('aria-valuetext',time);
    }
    this.range.style.setProperty('--played',`${this.duration>0?seconds/this.duration*100:0}%`);
  }
}
