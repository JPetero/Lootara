import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getGame } from "@/lib/catalog";
import ProductView from "@/components/ProductView";
import { isPaused } from "@/lib/availability";

export const dynamic = "force-dynamic";


export async function generateMetadata({ params }) {
  const g = getGame((await params).slug);
  return { title: g ? `${g.name} ${g.currency === "Wallet" ? "Gift Card" : g.currency} | Lootara` : "Lootara" };
}

export default async function GamePage({ params }) {
  const game = getGame((await params).slug);
  if (!game) notFound();
  return <Suspense><ProductView game={game} paused={await isPaused(game.slug)} /></Suspense>;
}
