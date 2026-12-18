'use client';
import {useEffect,useRef,useState} from 'react';
import {requestCustomerOrder,requestCustomerOrderDocuments,type CustomerOrderDetail,type CustomerOrderDocuments} from '@/src/interface/account-orders';
export type OrderView='details'|'tracking'|'invoice'|'reorder';

export function useOrderDetails(id:string,userId:string){
  const [view,setView]=useState<OrderView|null>(null),[detail,setDetail]=useState<CustomerOrderDetail|null>(null);
  const [pending,setPending]=useState(false),[error,setError]=useState('');
  const [documents,setDocuments]=useState<CustomerOrderDocuments|null>(null);
  const revision=useRef(0),controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>{revision.current++;controller.current?.abort();},[id,userId]);
  function close(){
    revision.current++;controller.current?.abort();setView(null);setDetail(null);setDocuments(null);setError('');setPending(false);
  }
  async function open(next:OrderView){
    const current=++revision.current;
    controller.current?.abort();const request=new AbortController();controller.current=request;
    setView(next);setDetail(null);setDocuments(null);setError('');setPending(true);
    if(next==='invoice'){
      const result=await requestCustomerOrderDocuments(id,userId,{signal:request.signal});
      if(current!==revision.current)return;
      if(result.ok)setDocuments(result.value);else setError(result.error.message);
      setPending(false);return;
    }
    const result=await requestCustomerOrder(id,userId,{signal:request.signal});
    if(current!==revision.current)return;
    if(result.ok)setDetail(result.value);else setError(result.error.message);
    setPending(false);
  }
  return {view,detail,documents,pending,error,open,close};
}
export type OrderDetailsState=ReturnType<typeof useOrderDetails>;
