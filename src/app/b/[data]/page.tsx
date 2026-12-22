import type { Metadata } from "next";
import { MascotFrame } from "@/components/Cat";
import { PayView } from "@/components/PayView";
import { Screen } from "@/components/Screen";
import { decodeBill } from "@/lib/split";

type Props = { params: Promise<{ data: string }>; searchParams?: Promise<{ for?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { data } = await params;
  const bill = decodeBill(data);
  return {
    title: bill ? `${bill.payer} paid${bill.title ? ` · ${bill.title}` : ""}` : "Link problem",
    robots: { index: false, follow: false },
  };
}

export default async function BillPage({ params, searchParams }: Props) {
  const { data } = await params;
  const who = (await searchParams)?.for;
  const bill = decodeBill(data);
  if (!bill) {
    return (
      <Screen tone="coral" title={<>Hmm, that link is broken.</>}>
        <MascotFrame mood="sad" tone="coral" />
        <p className="lead">Ask whoever sent it to share the link again. If it was cut off in the chat, copy the whole thing.</p>
        <a className="btn" href="/">
          Split a new bill
        </a>
      </Screen>
    );
  }
  return <PayView bill={bill} hash={data} who={typeof who === "string" ? who : undefined} />;
}
