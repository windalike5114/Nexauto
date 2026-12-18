import type { Route } from 'next';

const STATIC_PATH = /^\/(?:about|account|admin(?:\/(?:inventory|analytics))?|blog|cart|checkout(?:\/(?:success|cancel|link))?|contact|faq|parts(?:\/wipers)?|policy|privacy|promotion|returns|shipping|shop|specials|terms|warranty|wiper-installation-guides)?$/;
const DETAIL_PATH = /^\/(?:products|wipers|brake-pads|oil-filters|bulbs|blog|parts|admin\/(?:orders|customers|analytics))\/[^/]+$/;

export function isAppRoute(value:string):value is Route {
  if(!value.startsWith('/')||value.startsWith('//')||/[\\\r\n]/.test(value))return false;
  try{const url=new URL(value,'https://nexautoparts.co.nz');return STATIC_PATH.test(url.pathname)||DETAIL_PATH.test(url.pathname);}catch{return false;}
}
export function appRoute(value:string):Route {return isAppRoute(value)?value:'/shop';}
export {buildBreadcrumbTrail} from './breadcrumbs';
export type {BreadcrumbItem} from './breadcrumbs';
