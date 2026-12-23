import { useEffect, useState } from 'react';
import apiClient from './apiClient';
import { uploadImage } from './api/imageUploadService';

const endpoint = '/creators/portal/avatar';
const changed = 'creator-account-avatar';

export function useCreatorAccountAvatar(id?: string) {
  const [photo, setPhoto] = useState<{id:string;url:string}>();
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const update = (event: Event) => {
      const next = (event as CustomEvent<{id:string;url:string}>).detail;
      if (next.id === id) {
        controller.abort();
        setPhoto(next);
      }
    };
    window.addEventListener(changed, update);
    void apiClient.get(endpoint, {signal: controller.signal}).then(({data}) => {
      if (!controller.signal.aborted) setPhoto({id, url:data?.data?.url || ''});
    }).catch(() => { /* Keep initials if the account image is unavailable. */ });
    return () => {
      controller.abort();
      window.removeEventListener(changed, update);
    };
  }, [id]);
  return photo && photo.id === id ? photo.url : undefined;
}

export async function uploadCreatorAccountAvatar(id:string, file: File, signal: AbortSignal) {
  const {url} = await uploadImage<{url:string}>(endpoint, file, signal);
  if (!url) throw new Error('Missing avatar URL');
  if (!signal.aborted) window.dispatchEvent(new CustomEvent(changed, {detail:{id,url}}));
}
