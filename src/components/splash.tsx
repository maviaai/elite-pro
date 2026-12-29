import { useEffect, useState, type ReactNode } from "react";

export function SplashGate({ children }: { children: ReactNode }) {
  const [launch,setLaunch]=useState(true);
  useEffect(()=>{
    const timer=setTimeout(()=>setLaunch(false), matchMedia("(prefers-reduced-motion: reduce)").matches ? 300 : 850);
    return ()=>clearTimeout(timer);
  },[]);
  return <>
    {launch && <div role="status" className="launch-screen fixed inset-0 z-[100] grid place-items-center bg-bg">
      <div className="flex flex-col items-center gap-5">
        <img width="88" height="88" src="/__grok/icon-192.png" alt="" className="rounded-3xl shadow-xl"/>
        <span className="text-xl font-bold tracking-[.18em]">ELITE PRO</span>
      </div>
    </div>}
    {children}
  </>;
}
