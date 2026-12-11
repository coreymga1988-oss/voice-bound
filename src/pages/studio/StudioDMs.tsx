import DirectMessagesPanel from '@/src/components/messaging/DirectMessagesPanel';

export default function StudioDMs() {
  return (
    <div className="flex-1 p-4 overflow-hidden">
      <DirectMessagesPanel compact />
    </div>
  );
}
