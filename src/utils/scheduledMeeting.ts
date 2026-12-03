export interface ScheduledMeeting {
  id: string;
  roomName: string;
  topic: string;
  scheduledTime: number;
  status: 'scheduled' | 'cancelled';
}

/** Decode the meeting format shared with Android; treat malformed messages as text. */
export function parseScheduledMeeting(content: string): ScheduledMeeting | null {
  if (!content.startsWith('[ScheduledMeet:') || !content.endsWith(']')) return null;
  const fields: Record<string, string> = {};
  for (const part of content.slice('[ScheduledMeet:'.length, -1).split(',')) {
    const separator = part.indexOf('=');
    if (separator > 0) fields[part.slice(0, separator).trim()] = part.slice(separator + 1).trim();
  }
  const scheduledTime = Number(fields.scheduledTime);
  if (!fields.id || !/^[A-Za-z0-9_-]{1,128}$/.test(fields.roomName || '') || !Number.isSafeInteger(scheduledTime) || scheduledTime <= 0 || !Number.isFinite(new Date(scheduledTime).getTime())) return null;
  if (fields.status !== 'scheduled' && fields.status !== 'cancelled') return null;
  return { id: fields.id, roomName: fields.roomName, topic: fields.topic || 'Consultation', scheduledTime, status: fields.status };
}
