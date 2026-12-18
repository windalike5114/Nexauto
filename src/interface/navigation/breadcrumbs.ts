import {campaignState} from '../../domain/campaign';
import {catalogueCategories,readCategory} from '../../domain/catalogue';

export type BreadcrumbItem={label:string;href?:string};
const HOME:BreadcrumbItem={label:'Home',href:'/'};
const SHOP:BreadcrumbItem={label:'Shop',href:'/shop'};
const PARTS:BreadcrumbItem={label:'Parts',href:'/parts'};
const productCategories:Record<string,string>={wipers:'wipers','oil-filters':'filters','brake-pads':'brakes',bulbs:'bulbs'};
const pageNames:Record<string,string>={account:'My Account',contact:'Contact',about:'About Us',faq:'FAQs',shipping:'Shipping',returns:'Returns & Refunds',
  warranty:'Warranty',privacy:'Privacy Policy',terms:'Terms & Conditions',policy:'Policies',promotion:'Promotions',specials:campaignState().active?campaignState().label:'Weekly Deals','wiper-installation-guides':'Installation Guides'};

function categoryItem(value:string|undefined,root:string):BreadcrumbItem|undefined{
  const category=readCategory(value);
  const label=catalogueCategories.find(([id])=>id===category)?.[1];
  return category!=='all'&&label?{label,href:root+'?category='+category}:undefined;
}

function currentLabel(value:string|undefined,fallback:string){
  try{return value?decodeURIComponent(value).slice(0,120):fallback;}catch{return fallback;}
}
function checkoutDetailLabel(detail:string){
  const names:Record<string,string>={success:'Payment status',cancel:'Payment cancelled',saved:'Saved checkout',return:'Saved checkout',
    'draft-resume':'Saved checkout','draft-return':'Saved checkout'};
  return names[detail]??'Checkout details';
}

function shoppingTrail(path:string[],category:string|null,hasVehicle:boolean):BreadcrumbItem[]|null{
  const [page,detail]=path;
  if(page==='shop'||page==='parts'){
    const chosen=categoryItem(category??detail,'/'+page);
    return [HOME,SHOP,...(page==='parts'?[PARTS]:[]),...(chosen?[chosen]:[])];
  }
  const productCategory=page?productCategories[page]:undefined;
  if(productCategory||page==='products'){
    const chosen=categoryItem(productCategory,hasVehicle?'/parts':'/shop');
    return [HOME,SHOP,...(hasVehicle?[PARTS]:[]),...(chosen?[chosen]:[]),{label:page==='products'?'Product details':currentLabel(detail,'Product details')}];
  }
  if(page==='cart'||page==='checkout'){
    return [HOME,SHOP,{label:'Cart',href:'/cart'},...(page==='checkout'?[{label:'Checkout',href:'/checkout'}]:[]),
      ...(detail&&detail!=='link'?[{label:checkoutDetailLabel(detail)}]:[])];
  }
  return null;
}

export function buildBreadcrumbTrail(pathname:string,category:string|null,hasVehicle:boolean):BreadcrumbItem[]{
  if(pathname==='/')return [];
  const path=pathname.split('/').filter(Boolean),[page,detail]=path;
  const shopping=shoppingTrail(path,category,hasVehicle);
  let trail=shopping??[HOME,{label:pageNames[page??'']??'Page'}];
  if(page==='blog')trail=[HOME,{label:'Blog',href:'/blog'},...(detail?[{label:'Article'}]:[])];
  if(page==='admin')trail=[HOME,{label:'Admin',href:'/admin'},...(detail?[{label:detail==='inventory'?'Inventory':detail==='orders'?'Order details':'Customer details'}]:[])];
  return trail.map((item,index)=>index===trail.length-1?{label:item.label}:item);
}
