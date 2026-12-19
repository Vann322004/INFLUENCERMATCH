import React, { useState } from 'react';
import { Avatar } from 'antd';
import { creatorProfileImage } from './discoveryUtils';

interface CreatorAvatarProps {
  src?: string;
  fallbackSrc?: string;
  name?: string;
  size?: number;
  style?: React.CSSProperties;
}

export const CreatorAvatar: React.FC<CreatorAvatarProps> = ({ src, fallbackSrc, name, size = 48, style }) => {
  const cleanName = name || 'Nhà sáng tạo';
  const primaryUrl = creatorProfileImage(src);
  const fallbackUrl = creatorProfileImage(fallbackSrc);
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const imageUrl = [primaryUrl, fallbackUrl].find(url => url && !failedUrls.includes(url));
  const words = cleanName
    .trim()
    .split(/\s+/)
    .map(word => Array.from(word).filter(ch => /[\p{L}\p{N}]/u.test(ch)).join(''))
    .filter(Boolean);
  const initial = (
    words.length > 1
      ? Array.from(words[0])[0] + Array.from(words[words.length - 1])[0]
      : words[0]
        ? Array.from(words[0]).slice(0, 2).join('')
        : 'C'
  ).toLocaleUpperCase('vi-VN');

  return (
    <Avatar
      src={
        imageUrl ? (
          <img
            src={imageUrl}
            alt={cleanName}
            referrerPolicy="no-referrer"
            onError={() => setFailedUrls(previous => previous.includes(imageUrl) ? previous : [...previous, imageUrl])}
          />
        ) : (
          undefined
        )
      }
      size={size}
      style={{
        border: '2px solid #E2E8F0',
        flexShrink: 0,
        backgroundColor: '#6D28D9',
        color: '#ffffff',
        fontWeight: 500,
        ...style,
      }}
    >
      {initial}
    </Avatar>
  );
};

export default CreatorAvatar;

