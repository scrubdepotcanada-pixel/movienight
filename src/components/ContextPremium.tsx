"use client";
import {useEffect,useState} from "react";
import {useSession} from "next-auth/react";
import Link from "next/link";
import {rememberUpgradePlacement} from "@/lib/results-funnel";

export default function ContextPremium({message,placement}:{message:string;placement:string}) {
  const {data,status}=useSession();
  const [free,setFree]=useState<string>();
  const id=data?.user?.id;
  useEffect(()=>{
    if(!id) return;
    const controller=new AbortController();
    fetch("/api/premium",{signal:controller.signal}).then(r=>r.ok?r.json():null)
      .then(info=>{if(info?.isPremium===false)setFree(id);}).catch(()=>{});
    return ()=>controller.abort();
  },[id]);
  if(status!=="unauthenticated" && (!id || free!==id)) return null;
  return <aside className="my-6 rounded-2xl border border-purple-800 bg-purple-950/30 p-5 text-sm text-gray-200">
    {message} <Link href="/premium" onClick={()=>rememberUpgradePlacement(placement)} className="font-semibold text-purple-200 underline">Explore Premium</Link>
  </aside>;
}
