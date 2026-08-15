import Link from "next/link";
import { notFound } from "next/navigation";
import { GlassCard } from "@lingualoop/ui";
import { prisma } from "@lingualoop/db";
import { requireRole } from "@/lib/auth";
import { MessageComposer } from "@/features/teacher/messages/message-composer";

export default async function TeacherConversationPage({ params }: { params: Promise<{ conversationId: string }> }) {
  const user = await requireRole("teacher");
  const { conversationId } = await params;
  const conversation = await prisma.conversation.findFirst({ where: { id: conversationId, orgId: user.orgId, classGroupId: user.classGroupId, participants: { some: { userId: user.id } } }, include: { participants: { include: { user: { select: { id: true, name: true, memberships: { where: { classGroupId: user.classGroupId }, select: { status: true } } } } } }, messages: { orderBy: { createdAt: "asc" }, take: 200, include: { sender: { select: { name: true } } } } } });
  if (!conversation || conversation.participants.some((participant) => participant.user.memberships[0]?.status !== "active")) notFound();
  await prisma.conversationParticipant.update({ where: { conversationId_userId: { conversationId, userId: user.id } }, data: { lastReadAt: new Date() } });
  const other = conversation.participants.find((participant) => participant.userId !== user.id)?.user;
  return <div className="mx-auto flex w-full max-w-3xl flex-col gap-5"><header><Link href="/teach/messages" className="text-body-sm font-semibold text-primary">← Messages</Link><h1 className="mt-2 text-headline-md">{other?.name ?? "Conversation"}</h1><p className="text-body-sm text-on-surface-variant">{conversation.subject || "Direct message"}</p></header><GlassCard className="p-6"><ol className="space-y-4">{conversation.messages.map((message) => <li key={message.id} className={`flex ${message.senderId === user.id ? "justify-end" : "justify-start"}`}><div className={`max-w-[85%] rounded-2xl p-3 ${message.senderId === user.id ? "bg-primary text-on-primary" : "bg-surface-container"}`}><p className="text-[11px] font-semibold">{message.sender.name}</p><p className="whitespace-pre-wrap text-body-sm">{message.body}</p><time className="mt-1 block text-[10px] opacity-70">{message.createdAt.toLocaleString()}</time></div></li>)}</ol><div className="mt-6"><MessageComposer conversationId={conversation.id} /></div></GlassCard></div>;
}
