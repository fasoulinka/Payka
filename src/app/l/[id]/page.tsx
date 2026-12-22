import type { Metadata } from "next";
import { LiveView } from "@/components/LiveView";

type Props = { params: Promise<{ id: string }>; searchParams?: Promise<{ for?: string }> };

export const metadata: Metadata = { title: "Pick your items", robots: { index: false, follow: false } };

export default async function LivePage({ params, searchParams }: Props) {
  const { id } = await params;
  const who = (await searchParams)?.for;
  return <LiveView id={id.slice(0, 20)} who={typeof who === "string" ? who : undefined} />;
}
