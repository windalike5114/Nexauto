'use client';
import {createContext,useContext} from 'react';
import {useCartModel,type CartModel} from './model';
import {CartDrawer} from './drawer';
const CartContext=createContext<CartModel|null>(null);
export function CartProvider({children}:{children:React.ReactNode}){
  const cart=useCartModel();
  return <CartContext.Provider value={cart}>{children}<CartDrawer cart={cart}/></CartContext.Provider>;
}
export function useCart(){
  const cart=useContext(CartContext);
  if(!cart)throw new Error('CartProvider is required.');
  return cart;
}
