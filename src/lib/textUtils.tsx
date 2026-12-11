import React from 'react';

const URL_REGEX = /(https?:\/\/[^\s<>"{}|\\^`[\]]+)/gi;

export function renderMessageRichText(text: string): React.ReactNode {
  if (!text) return null;
  const urlParts = text.split(URL_REGEX);
  return urlParts.map((part, idx) => {
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={`u-${idx}`}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="underline text-primary hover:text-accent break-all"
          onClick={(e) => e.stopPropagation()}
        >
          {part}
        </a>
      );
    }
    const mentionParts = part.split(/(@[\w .'-]+?)(?=\s|$|[,.!?])/g);
    return mentionParts.map((mPart, mIdx) => {
      if (mPart.startsWith('@') && mPart.length > 1) {
        return (
          <span key={`m-${idx}-${mIdx}`} className="text-primary font-semibold">
            {mPart}
          </span>
        );
      }
      return <React.Fragment key={`t-${idx}-${mIdx}`}>{mPart}</React.Fragment>;
    });
  });
}

export function getYouTubeEmbedUrl(url?: string | null, autoplay = false): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    let videoId: string | null = null;
    if (u.hostname.includes('youtu.be')) {
      videoId = u.pathname.slice(1).split('/')[0];
    } else if (u.hostname.includes('youtube.com')) {
      if (u.pathname.startsWith('/embed/')) {
        videoId = u.pathname.replace('/embed/', '').split('/')[0];
      } else if (u.pathname.startsWith('/shorts/')) {
        videoId = u.pathname.replace('/shorts/', '').split('/')[0];
      } else {
        videoId = u.searchParams.get('v');
      }
    }
    if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return `https://www.youtube.com/embed/${videoId}${autoplay ? '?autoplay=1' : ''}`;
    }
  } catch {
    return null;
  }
  return null;
}
