import React, { useEffect, useState } from 'react';
import { generateQrSvgString } from '../utils/qr';

interface CardQRCodeProps {
  payload: string;
  sizeStyle: React.CSSProperties;
  className?: string;
  onClick?: () => void;
  title?: string;
}

/** Crisp offline inline QR SVG — renders razor sharp on screen, print preview, and physical A4 PDF */
export const CardQRCode: React.FC<CardQRCodeProps> = ({
  payload,
  sizeStyle,
  className = '',
  onClick,
  title,
}) => {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let active = true;
    generateQrSvgString(payload)
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup('');
      });
    return () => {
      active = false;
    };
  }, [payload]);

  if (!svgMarkup) {
    return (
      <div
        style={{
          ...sizeStyle,
          backgroundColor: '#ffffff',
          border: '0.2mm solid #000000',
          boxSizing: 'border-box',
        }}
        className={className}
      />
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        aria-label={title || 'Show QR code'}
        style={{
          ...sizeStyle,
          padding: 0,
          border: 'none',
          background: '#ffffff',
          display: 'block',
          lineHeight: 0,
        }}
        className={`shrink-0 hover:opacity-80 transition-opacity ${className}`}
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
      />
    );
  }

  return (
    <div
      style={{
        ...sizeStyle,
        padding: 0,
        background: '#ffffff',
        lineHeight: 0,
        display: 'block',
      }}
      className={`shrink-0 ${className}`}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
};
