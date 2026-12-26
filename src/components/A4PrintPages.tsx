import React from 'react';
import { CompanyProfile, JobCardRecord } from '../types/jobCard';
import { JobCardSheet } from './JobCardSheet';

/** Split cards strictly 2 per A4 portrait page (5 cards = 3 pages; last odd card on upper half only) */
export function chunkCardsIntoPages(cards: JobCardRecord[]): JobCardRecord[][] {
  const pages: JobCardRecord[][] = [];
  for (let i = 0; i < cards.length; i += 2) {
    pages.push(cards.slice(i, i + 2));
  }
  return pages;
}

interface A4PrintPagesProps {
  cards: JobCardRecord[];
  companyProfile: CompanyProfile;
  /** 'preview' displays scaled real-mm A4 pages with page numbers outside paper; 'print' renders strictly print pages */
  mode: 'preview' | 'print';
  zoom?: number;
}

/**
 * SINGLE shared layout engine used by BOTH Print Preview and window.print()!
 * Guarantees 100% identical borders, widths, positions, and pagination:
 * - A4 Portrait: 210mm x 297mm
 * - Card: 180.7mm x 126mm, left: 15.24mm
 * - Upper card: top: 10.16mm
 * - Lower card: top: 160mm
 * - Dashed cut line: top: 148.5mm (shown whenever a page has 2 cards)
 * - 1 card: upper half only, lower half completely blank. Never stretched or centered!
 */
export const A4PrintPages: React.FC<A4PrintPagesProps> = ({
  cards,
  companyProfile,
  mode,
  zoom = 1,
}) => {
  const pages = chunkCardsIntoPages(cards);
  const totalPages = pages.length;

  // Approximate pixel equivalents at 96dpi for clean outer scaled frame box in preview
  const pageWidthPx = 793.7; // 210mm
  const pageHeightPx = 1122.5; // 297mm

  return (
    <>
      {pages.map((pair, pageIdx) => {
        const isLast = pageIdx === totalPages - 1;
        const pageContent = (
          <div
            className={mode === 'print' ? 'print-a4-page' : 'preview-a4-page'}
            style={
              mode === 'preview'
                ? {
                    position: 'relative',
                    width: '210mm',
                    height: '297mm',
                    backgroundColor: '#ffffff',
                    overflow: 'hidden',
                    boxSizing: 'border-box',
                    boxShadow: '0 4px 20px rgba(15, 23, 42, 0.16)',
                    transform: `scale(${zoom})`,
                    transformOrigin: 'top left',
                  }
                : undefined
            }
          >
            {/* UPPER CARD SLOT — ALWAYS top: 10.16mm, left: 15.24mm, 180.7mm x 126mm */}
            {pair[0] && (
              <div
                className={mode === 'print' ? 'print-card-slot print-card-top' : undefined}
                style={
                  mode === 'preview'
                    ? {
                        position: 'absolute',
                        left: '15.24mm',
                        top: '10.16mm',
                        width: '180.7mm',
                        height: '126mm',
                        overflow: 'hidden',
                        boxSizing: 'border-box',
                      }
                    : undefined
                }
              >
                <JobCardSheet
                  format={pair[0].formatSnapshot}
                  card={pair[0]}
                  companyProfile={companyProfile}
                  variant="print"
                />
              </div>
            )}

            {/* DASHED CUT LINE & LOWER CARD SLOT — ONLY when page has 2 cards */}
            {pair[1] && (
              <>
                <div
                  className={mode === 'print' ? 'print-cut-line' : undefined}
                  style={
                    mode === 'preview'
                      ? {
                          position: 'absolute',
                          left: 0,
                          top: '148.5mm',
                          width: '210mm',
                          borderTop: '0.35mm dashed #333333',
                        }
                      : undefined
                  }
                />
                <div
                  className={
                    mode === 'print' ? 'print-card-slot print-card-bottom' : undefined
                  }
                  style={
                    mode === 'preview'
                      ? {
                          position: 'absolute',
                          left: '15.24mm',
                          top: '160mm',
                          width: '180.7mm',
                          height: '126mm',
                          overflow: 'hidden',
                          boxSizing: 'border-box',
                        }
                      : undefined
                  }
                >
                  <JobCardSheet
                    format={pair[1].formatSnapshot}
                    card={pair[1]}
                    companyProfile={companyProfile}
                    variant="print"
                  />
                </div>
              </>
            )}
          </div>
        );

        if (mode === 'print') {
          return (
            <React.Fragment key={pageIdx}>
              {pageContent}
              {/* Ensure TypeScript knows isLast is handled purely by CSS :last-child */}
              {isLast ? null : null}
            </React.Fragment>
          );
        }

        // Preview wrapper with page number ABOVE paper (never printed!)
        return (
          <div key={pageIdx} className="flex flex-col items-center gap-2 shrink-0">
            <div className="flex items-center justify-between w-full max-w-[900px] text-xs font-medium text-slate-600 px-1 tabular-nums">
              <span>
                Page {pageIdx + 1} of {totalPages}
              </span>
              <span className="text-slate-500">
                {pair.length === 1
                  ? 'Upper half card · Lower half blank'
                  : '2 cards · Dashed cut line'}
              </span>
            </div>
            <div
              style={{
                width: `${pageWidthPx * zoom}px`,
                height: `${pageHeightPx * zoom}px`,
                position: 'relative',
                overflow: 'hidden',
                backgroundColor: '#ffffff',
              }}
            >
              {pageContent}
            </div>
          </div>
        );
      })}
    </>
  );
};
