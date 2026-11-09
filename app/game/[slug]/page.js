import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getGame, GAMES } from "@/lib/catalog";
import ProductView from "@/components/ProductView";

export function generateStaticParams() {
  return GAMES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }) {
  const g = getGame((await params).slug);
  return { title: g ? `${g.name} ${g.currency === "Wallet" ? "Gift Card" : g.currency} | Lootara` : "Lootara" };
}

export default async function GamePage({ params }) {
  const game = getGame((await params).slug);
  if (!game) notFound();
  return <Suspense><ProductView game={game} /></Suspense>;
}
