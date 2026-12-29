export interface ChatMessageViewItem {
  id: string;
  senderUid: string;
  senderRole: 'admin' | 'motoboy';
  senderName: string;
  text: string;
  createdAt: string;
}

export function formatChatTime(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatChatDateKey(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatChatDateLabel(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const todayKey = formatChatDateKey(now.toISOString());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = formatChatDateKey(yesterday.toISOString());
  const msgKey = formatChatDateKey(iso);
  if (msgKey === todayKey) return 'Hoje';
  if (msgKey === yesterdayKey) return 'Ontem';
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mo}/${yyyy}`;
}

export function formatUnreadBadge(count: number): string {
  if (count <= 0) return '';
  if (count > 99) return '99+';
  return String(count);
}

export function countUnreadGroupMessages(
  messages: Array<{ senderUid: string; createdAt: string }>,
  viewerUid: string,
  lastReadAt: string
): number {
  if (!viewerUid) return 0;
  let total = 0;
  for (const m of messages) {
    if (m.senderUid === viewerUid) continue;
    if (!lastReadAt || m.createdAt > lastReadAt) {
      total += 1;
    }
  }
  return total;
}
