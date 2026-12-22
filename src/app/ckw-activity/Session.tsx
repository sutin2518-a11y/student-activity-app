"use client";
import {resetActivityReads} from "@/lib/ckw-perf/activity-open";
import {supabase} from "@/lib/supabase";
import {useEffect,createContext,useContext,type ReactNode} from "react";
import {useSaHome} from "@/hooks/useSaHome";

const Session=createContext<ReturnType<typeof useSaHome>|null>(null);
export function ActivitySession({children}:{children:ReactNode}){
 const state=useSaHome(false);
 const {userId}=state;
  useEffect(()=>{
    const {data}=supabase.auth.onAuthStateChange((event,session)=>{
      if(event==="SIGNED_OUT"||event==="USER_UPDATED"||session?.user.id!==userId) resetActivityReads();
    });
    return ()=>data.subscription.unsubscribe();
  },[userId]);
 return <Session.Provider value={state} key={state.userId}>{children}</Session.Provider>;
}
export function useActivitySession(){
 const state=useContext(Session);
 if(!state)throw Error("Missing activity layout");
 return state;
}
