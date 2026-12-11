import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { clampStr } from './validation';
import type { NotificationType } from '@/src/types/models';

export async function createNotification({
  recipientUid,
  senderUid,
  type,
  title,
  body,
  link,
}: {
  recipientUid: string;
  senderUid: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
}): Promise<void> {
  if (!recipientUid || !senderUid) return;
  try {
    await addDoc(collection(db, 'notifications'), {
      recipientUid,
      senderUid,
      type,
      title: clampStr(title, 160),
      body: clampStr(body, 400),
      link: clampStr(link || '', 200),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Notification create failed:', error);
    try {
      handleFirestoreError(error, OperationType.CREATE, 'notifications');
    } catch {
      // Non-blocking notification failure
    }
  }
}
