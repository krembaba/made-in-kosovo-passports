import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** QR code for the product label, with a PNG download. Error correction "M" survives a little label wear. */
export function QrCode({ url, fileName }: { url: string; fileName: string }) {
  const [png, setPng] = useState<string>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(url, { width: 512, margin: 2, errorCorrectionLevel: 'M' }).then(
      (dataUrl) => !cancelled && setPng(dataUrl),
      (err: unknown) => !cancelled && setError(String(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (error) return <p role="alert">QR code failed: {error}</p>;
  if (!png) return <p className="muted">Drawing QR code…</p>;
  return (
    <figure className="qr">
      <img src={png} alt={`QR code linking to ${url}`} width={200} height={200} />
      <figcaption>
        <a className="mono small" href={url}>
          {url}
        </a>
        <a className="button primary" href={png} download={fileName}>
          Download PNG for the label
        </a>
      </figcaption>
    </figure>
  );
}
