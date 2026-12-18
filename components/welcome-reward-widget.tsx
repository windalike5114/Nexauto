"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Gift, X } from "lucide-react";
import { useCart } from "@/components/cart";
import {useCampaign} from './campaign';

const dismissedKey = "nexauto-welcome-reward-dismissed";
const shownKey = "nexauto-welcome-reward-shown";
const autoMinimizeMs = 12000;

type WidgetState = "hidden" | "card" | "tab";

export function WelcomeRewardWidget({suppressed=false}:{suppressed?:boolean}) {
  const campaign=useCampaign();
  const {reward:{status:welcomeRewardStatus,ready:welcomeRewardReady},drawer:{open:openDrawer,isOpen:isDrawerOpen}} = useCart();
  const pathname = usePathname();
  const [state, setState] = useState<WidgetState>("tab");
  const [confirmation, setConfirmation] = useState(false);
  const isEditing=useRewardEditing();

  useRewardPromotion(welcomeRewardStatus,setState);

  useRewardTimers(state,setState,setConfirmation);

  const shouldHideOnPage = pathname.startsWith("/checkout") || pathname.startsWith("/admin");

  if(!welcomeRewardReady || campaign.active || welcomeRewardStatus==='unavailable' || suppressed || isEditing || isDrawerOpen || shouldHideOnPage)return null;

  if (confirmation) {
    return (
      <div className="mx-auto max-w-7xl border-t border-black/10 bg-white px-4 py-3">
        <p className="text-sm font-black text-ink">Your one-time 10% off coupon is ready.</p>
        <button type="button" onClick={openDrawer} className="mt-3 h-10 rounded bg-ink px-4 text-sm font-black text-white">
          View Coupon
        </button>
      </div>
    );
  }

  if (state === "hidden" || shouldHideOnPage || welcomeRewardStatus === "used" || welcomeRewardStatus === "applied") return null;

  if(state==='tab')return <RewardEntry reopen={()=>setState('card')}/>;

  const signedInReward = welcomeRewardStatus === "available";

  return (
    <WelcomeRewardCard setState={setState} signedInReward={signedInReward} openDrawer={openDrawer}/>
  );
}

function RewardEntry({reopen}:{reopen:()=>void}){
  return <button type="button" onClick={()=>{trackRewardEvent('welcome_reward_reopened');reopen();}}
    className="mx-auto flex min-h-11 w-full max-w-7xl items-center justify-end gap-2 px-4 text-xs font-bold text-ink hover:text-signal sm:px-6 lg:px-8"
    aria-label="Open 10% off welcome coupon">
    <Gift className="h-4 w-4 text-signal"/>10% off
  </button>;
}

function trackRewardEvent(eventName: string) {
  window.dispatchEvent(new CustomEvent("nexauto:analytics", { detail: { event: eventName } }));
  const dataLayer:unknown='dataLayer' in window?window.dataLayer:undefined;
  if(Array.isArray(dataLayer))dataLayer.push({event:eventName});
}


type WelcomeRewardCardProps={
  setState:React.Dispatch<React.SetStateAction<WidgetState>>;
  signedInReward:boolean;
  openDrawer:() => void;
};
function WelcomeRewardCard({setState,signedInReward,openDrawer}:WelcomeRewardCardProps){
  return (<aside
      className="relative mx-auto max-w-7xl border-t border-black/10 bg-white px-4 py-3 text-ink sm:px-6 lg:px-8"
      aria-label="10% off welcome coupon"
    >
      <button
        type="button"
        onClick={() => {
          window.sessionStorage.setItem(dismissedKey, "true");
          trackRewardEvent("welcome_reward_closed");
          setState("tab");
        }}
        className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded border border-black/10 text-steel hover:text-ink"
        aria-label="Close welcome coupon"
      >
        <X className="h-4 w-4" />
      </button>
      <div className="flex gap-3 pr-12">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-signal text-white">
          <Gift className="h-5 w-5" />
        </span>
        <div>
          <p className="text-lg font-black">10% off welcome coupon</p>
          <p className="mt-1 text-sm font-bold leading-6 text-steel">
            {signedInReward ? "One-time use on an eligible order." : "Sign up for 10% off your first order."}
          </p>
        </div>
      </div>
      {signedInReward ? (
        <button
          type="button"
          onClick={() => {
            trackRewardEvent("welcome_reward_view_clicked");
            openDrawer();
          }}
          className="mt-3 h-11 rounded bg-ink px-4 text-sm font-black text-white hover:bg-black"
        >
          View Coupon
        </button>
      ) : (
        <Link
          href="/account?mode=sign-up"
          onClick={() => trackRewardEvent("welcome_reward_create_account_clicked")}
          className="mt-3 inline-flex h-11 items-center justify-center rounded bg-signal px-4 text-sm font-black text-white hover:bg-red-700"
        >
          Create Account
        </Link>
      )}
    </aside>);
}

function useRewardPromotion(welcomeRewardStatus:string,setState:React.Dispatch<React.SetStateAction<WidgetState>>){
  useEffect(() => {
    if (welcomeRewardStatus === "used" || welcomeRewardStatus === "applied") {
      setState("hidden");
      return;
    }

    const dismissed = window.sessionStorage.getItem(dismissedKey) === "true";
    const alreadyShown = window.sessionStorage.getItem(shownKey) === "true";

    if (dismissed) {
      setState("tab");
      return;
    }

    if (alreadyShown) {
      setState("tab");
      return;
    }

    setState("tab");

    const show = () => {
      window.sessionStorage.setItem(shownKey, "true");
      trackRewardEvent("welcome_reward_displayed");
      setState("card");
    };
    const timer = window.setTimeout(show, 8000);

    function onScroll() {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable <= 0) return;
      if (window.scrollY / scrollable >= 0.25) {
        window.clearTimeout(timer);
        window.removeEventListener("scroll", onScroll);
        show();
      }
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, [welcomeRewardStatus,setState]);
}

function useRewardTimers(state:WidgetState,setState:React.Dispatch<React.SetStateAction<WidgetState>>,setConfirmation:(value:boolean)=>void){
  useEffect(() => {
    if (state !== "card") return;

    const timer = window.setTimeout(() => {
      setState("tab");
    }, autoMinimizeMs);

    return () => window.clearTimeout(timer);
  }, [state,setState]);

  useEffect(() => {
    function onReady() {
      setConfirmation(true);
      window.setTimeout(() => setConfirmation(false), 6500);
    }

    window.addEventListener("nexauto:welcome-reward-ready", onReady);
    return () => window.removeEventListener("nexauto:welcome-reward-ready", onReady);
  }, [setConfirmation]);
}

function useRewardEditing(){
  const [editing,setEditing]=useState(false);
  useEffect(()=>{
    const update=()=>setEditing(document.activeElement instanceof HTMLElement &&
      document.activeElement.matches('input,select,textarea,[contenteditable="true"]'));
    const onBlur=()=>window.requestAnimationFrame(update);
    document.addEventListener('focusin',update);
    document.addEventListener('focusout',onBlur);
    return()=>{
      document.removeEventListener('focusin',update);
      document.removeEventListener('focusout',onBlur);
    };
  },[]);
  return editing;
}
