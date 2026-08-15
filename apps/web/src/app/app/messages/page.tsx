import Link from "next/link";
import { GlassCard } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";

export default async function LearnerMessagesPage() {
  const user = await requireRole("learner");
  const conversations = await prisma.conversation.findMany({ where: { orgId: user.orgId, classGroupId: user.classGroupId, participants: { some: { userId: user.id } } }, orderBy: { updatedAt: "desc" }, include: { participants: { include: { user: { select: { id: true, name: true } } } }, messages: { orderBy: { createdAt: "desc" }, take: 1 } } });
  return <div className="flex flex-col gap-6"><header><h1 className="text-headline-md">Messages</h1><p className="text-body-sm text-on-surface-variant">Private conversations with your teacher inside this class.</p></header>{conversations.length === 0 ? <GlassCard className="p-8 text-center">No messages yet. Your teacher can start a conversation from the class roster.</GlassCard> : <div className="grid gap-3">{conversations.map((conversation) => { const other = conversation.participants.find((participant) => participant.userId !== user.id)?.user; const last = conversation.messages[0]; return <Link key={conversation.id} href={`/app/messages/${conversation.id}`}><GlassCard className="p-5"><div className="flex justify-between gap-3"><div><h2 className="font-semibold">{other?.name ?? "Teacher"}</h2><p className="text-body-sm text-on-surface-variant">{conversation.subject || "Direct message"}</p>{last ? <p className="mt-2 line-clamp-1 text-body-sm">{last.senderId === user.id ? "You: " : ""}{last.body}</p> : null}</div><span className="text-primary">Open →</span></div></GlassCard></Link>; })}</div>}</div>;
}
