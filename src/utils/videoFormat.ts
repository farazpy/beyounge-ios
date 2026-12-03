export function getVideoFormat(mimeType: string | undefined, filenameOrUri: string): { contentType: string; ext: string } {
  const name = filenameOrUri.split('?')[0].toLowerCase();
  const mime = mimeType?.toLowerCase();
  if (mime === 'video/quicktime' || (!mime && name.endsWith('.mov'))) return { contentType: 'video/quicktime', ext: 'mov' };
  if (mime === 'video/mp4' || (!mime && name.endsWith('.mp4'))) return { contentType: 'video/mp4', ext: 'mp4' };
  if (mime === 'video/x-m4v' || (!mime && name.endsWith('.m4v'))) return { contentType: 'video/x-m4v', ext: 'm4v' };
  throw new Error('This video format is not supported. Select an MP4, MOV, or M4V video.');
}
