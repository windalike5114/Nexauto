'use client';
import {useEffect,useRef} from 'react';
export function useCartDialog(close:()=>void){
  const panel=useRef<HTMLElement|null>(null);
  useEffect(()=>{
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';panel.current?.focus();
    function keydown(event:KeyboardEvent){
      if(event.key==='Escape'){close();return;}
      if(event.key!=='Tab'||!panel.current)return;
      const items=panel.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),[tabindex="0"]');
      const first=items[0],last=items[items.length-1];
      if(!first||!last){event.preventDefault();panel.current.focus();return;}
      if(event.shiftKey&&(document.activeElement===first||document.activeElement===panel.current)){
        event.preventDefault();last.focus();
      }else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
    document.addEventListener('keydown',keydown);
    return()=>{document.removeEventListener('keydown',keydown);document.body.style.overflow=previousOverflow;previous?.focus();};
  },[close]);
  return panel;
}
