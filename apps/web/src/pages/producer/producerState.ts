import { useEffect, useState } from 'react';
import type { Producer } from '@mik/shared';

const KEY = 'mik.producerId';

/** No auth in the PoC: the producer UI acts as the demo producer picked here (remembered per browser). */
export function useSelectedProducer(producers: Producer[] | undefined): [Producer | undefined, (id: string) => void] {
  const [id, setId] = useState(() => localStorage.getItem(KEY) ?? '');

  useEffect(() => {
    if (producers?.length && !producers.some((p) => p.id === id)) setId(producers[0]!.id);
  }, [producers, id]);

  const select = (next: string) => {
    localStorage.setItem(KEY, next);
    setId(next);
  };
  return [producers?.find((p) => p.id === id), select];
}

/** Absolute public URL for the QR code. PUBLIC_BASE_URL (laptop LAN IP for the phone demo) wins over the current origin. */
export function publicPassportUrl(id: string): string {
  const base = (import.meta.env.PUBLIC_BASE_URL || window.location.origin).replace(/\/+$/, '');
  return `${base}/p/${id}`;
}

/** Block explorer link on the testnet (VITE_EXPLORER_URL_<chainId>); none for the local chain. */
export function explorerAddressUrl(chainId: number, address: string): string | undefined {
  const base = (import.meta.env as Record<string, string | undefined>)[`VITE_EXPLORER_URL_${chainId}`];
  return base ? `${base.replace(/\/+$/, '')}/address/${address}` : undefined;
}
