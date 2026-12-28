import { ImageOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { complaintService } from '@/services/api';
import { cn } from '@/utils';

interface ProtectedImageProps {
  protectedUrl: string;
  alt: string;
  className?: string;
}

export function ProtectedImage({ protectedUrl, alt, className }: ProtectedImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    complaintService
      .fetchProtectedImageBlobUrl(protectedUrl)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setObjectUrl(url);
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [protectedUrl]);

  if (failed) {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center rounded-xl border border-civic-border bg-civic-surface p-4 text-xs text-civic-muted',
          className,
        )}
      >
        <ImageOff className="mb-1.5 h-5 w-5" aria-hidden="true" />
        <span>Protected image unavailable</span>
      </div>
    );
  }

  if (!objectUrl) {
    return <div className={cn('animate-pulse rounded-xl bg-civic-surface', className)} />;
  }

  return <img src={objectUrl} alt={alt} className={cn('object-cover', className)} />;
}
