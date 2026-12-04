'use client';

import React, { useEffect, useRef, useState } from 'react';
import { fetchAuthenticatedImageBlobUrl, isProtectedAvatarUrl } from '@/lib/api';

type AuthenticatedAvatarProps = {
  src: string | null | undefined;
  alt?: string;
  className?: string;
  referrerPolicy?: React.ImgHTMLAttributes<HTMLImageElement>['referrerPolicy'];
  /** Bump after re-upload so the same API path refetches image bytes. */
  cacheBustKey?: string | number;
  fallback?: React.ReactNode;
};

/**
 * Renders profile photos. API avatar URLs require Authorization; this component fetches
 * them with the session access token and displays a blob URL.
 */
export const AuthenticatedAvatar: React.FC<AuthenticatedAvatarProps> = ({
  src,
  alt = '',
  className,
  referrerPolicy = 'no-referrer',
  cacheBustKey,
  fallback = null,
}) => {
  const [displaySrc, setDisplaySrc] = useState<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setDisplaySrc(null);

    if (!src) return;

    if (!isProtectedAvatarUrl(src)) {
      setDisplaySrc(src);
      return;
    }

    let cancelled = false;

    void fetchAuthenticatedImageBlobUrl(src, { cacheBust: cacheBustKey != null }).then((blobUrl) => {
      if (cancelled) {
        if (blobUrl && isProtectedAvatarUrl(src)) URL.revokeObjectURL(blobUrl);
        return;
      }
      if (blobUrl) {
        objectUrlRef.current = blobUrl;
        setDisplaySrc(blobUrl);
      }
    });

    return () => {
      cancelled = true;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [src, cacheBustKey]);

  if (!displaySrc) return <>{fallback}</>;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={displaySrc} alt={alt} className={className} referrerPolicy={referrerPolicy} />
  );
};