import React, { useEffect, useRef, useState } from 'react';

export type AdFormat = '320x50' | '300x250';
export const HIDE_ALL_ADS = false;

interface AdBannerProps {
  className?: string;
  label?: string;
  format?: AdFormat;
  priorityPrimary?: boolean;
  delayMs?: number;
  keepSpace?: boolean;
  onStatusChange?: (hasAd: boolean) => void;
}

const PLACEMENT_CONFIG: Record<
  AdFormat,
  { placement: string; width: number; height: number }
> = {
  '300x250': {
    placement: 'baa7cc78fcba3fd3f529f4be86c9a63cae7ec160',
    width: 300,
    height: 250,
  },
  '320x50': {
    placement: '08b7db13a6d76ff83899aa3766f3e1deb91abd17',
    width: 320,
    height: 50,
  },
};

interface QueueEntry {
  priority: boolean;
  run: (done: () => void) => () => void;
}

interface PlacementQueue {
  activeCount: number;
  high: QueueEntry[];
  normal: QueueEntry[];
}

const placementQueues = new Map<string, PlacementQueue>();
let globalSlotCounter = 0;

const hasVisitorId = (): boolean => {
  try {
    return Boolean(window.localStorage.getItem('bengalads_visitor_id_v1'));
  } catch {
    return true;
  }
};

const getQueue = (placement: string): PlacementQueue => {
  let q = placementQueues.get(placement);
  if (!q) {
    q = { activeCount: 0, high: [], normal: [] };
    placementQueues.set(placement, q);
  }
  return q;
};

const pumpQueue = (placement: string) => {
  const q = getQueue(placement);
  // Warm up visitor ID with concurrency 1 on first visit, then allow up to 8 concurrent unique-target requests
  const maxConcurrent = hasVisitorId() ? 8 : 1;

  while (q.activeCount < maxConcurrent && (q.high.length > 0 || q.normal.length > 0)) {
    const entry = q.high.length > 0 ? q.high.shift()! : q.normal.shift()!;
    q.activeCount += 1;

    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      q.activeCount = Math.max(0, q.activeCount - 1);
      pumpQueue(placement);
    };

    try {
      entry.run(done);
    } catch {
      done();
    }
  }
};

const isZoneVisible = (zone: HTMLElement): boolean => {
  if (zone.childNodes.length === 0) return false;
  if (zone.style.display === 'none') return false;
  const h = zone.style.height;
  if (h !== '0' && h !== '0px') return true;
  if (zone.scrollHeight > 0 || zone.offsetHeight > 0) return true;
  return Boolean(zone.querySelector('iframe, img, a, ins'));
};

export const AdBanner: React.FC<AdBannerProps> = ({
  className = '',
  label = 'Sponsored Ad',
  format = '320x50',
  priorityPrimary = false,
  delayMs = 0,
  onStatusChange,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const statusCbRef = useRef(onStatusChange);
  statusCbRef.current = onStatusChange;

  const [hasAd, setHasAd] = useState(false);

  const { placement, width, height } =
    PLACEMENT_CONFIG[format] || PLACEMENT_CONFIG['320x50'];

  useEffect(() => {
    if (HIDE_ALL_ADS) return;
    const wrapper = wrapperRef.current;
    const container = containerRef.current;
    if (!wrapper || !container) return;

    let unmounted = false;
    let enqueued = false;
    setHasAd(false);
    statusCbRef.current?.(false);
    container.replaceChildren();

    // Unique DOM target ID per AdBanner instance prevents cross-slot overwrite and navigation clobbering
    const slotId = ++globalSlotCounter;
    const uniqueZoneId = `zone-${placement}-s${slotId}`;
    const encodedTarget = encodeURIComponent(uniqueZoneId);

    const zone = document.createElement('div');
    zone.id = uniqueZoneId;
    zone.style.width = `${width}px`;
    zone.style.height = '0';
    zone.style.maxWidth = '100%';
    zone.style.overflow = 'hidden';
    zone.style.display = 'none';
    zone.style.margin = '0 auto';
    container.appendChild(zone);

    let lastVisible = false;
    let pollTimer: number | null = null;
    let stopPollTimer: number | null = null;

    const syncVisibility = () => {
      if (unmounted) return;
      const visible = isZoneVisible(zone);
      if (visible !== lastVisible) {
        lastVisible = visible;
        setHasAd(visible);
        statusCbRef.current?.(visible);
        if (visible && pollTimer !== null) {
          window.clearInterval(pollTimer);
          pollTimer = null;
        }
      }
    };

    const zoneObserver = new MutationObserver(syncVisibility);
    zoneObserver.observe(zone, {
      attributes: true,
      childList: true,
      subtree: true,
      attributeFilter: ['style', 'class'],
    });
    zone.addEventListener('load', syncVisibility, true);

    let cancelActiveTurn: (() => void) | null = null;
    const injectedScripts: HTMLScriptElement[] = [];

    const entry: QueueEntry = {
      priority: priorityPrimary,
      run: (done) => {
        if (unmounted || !container.isConnected) {
          done();
          return () => {};
        }

        let turnClosed = false;
        let headObserver: MutationObserver | null = null;
        let delayTimer: number | null = null;
        let settleTimer: number | null = null;
        let safetyTimer: number | null = null;

        // Start polling ONLY when this slot begins executing so queued slots never time out prematurely
        if (pollTimer === null && !lastVisible) {
          pollTimer = window.setInterval(syncVisibility, 400);
          stopPollTimer = window.setTimeout(() => {
            if (pollTimer !== null) {
              window.clearInterval(pollTimer);
              pollTimer = null;
            }
          }, 45000);
        }

        const finishTurn = () => {
          if (turnClosed) return;
          turnClosed = true;
          if (delayTimer !== null) window.clearTimeout(delayTimer);
          if (settleTimer !== null) window.clearTimeout(settleTimer);
          if (safetyTimer !== null) window.clearTimeout(safetyTimer);
          if (headObserver) headObserver.disconnect();
          syncVisibility();
          done();
        };

        cancelActiveTurn = () => {
          finishTurn();
        };

        const scheduleSettle = (ms: number) => {
          if (settleTimer !== null) window.clearTimeout(settleTimer);
          settleTimer = window.setTimeout(finishTurn, ms);
        };

        // Watch document.head for Stage 2 (&vid=) script belonging strictly to this unique target
        headObserver = new MutationObserver((mutations) => {
          for (const mutation of mutations) {
            mutation.addedNodes.forEach((node) => {
              if (
                node instanceof HTMLScriptElement &&
                node.src.includes('bengalads.com/widget-render.php') &&
                node.src.includes(`target=${encodedTarget}`) &&
                node.src.includes('vid=')
              ) {
                injectedScripts.push(node);
                const onStage2Complete = () => {
                  syncVisibility();
                  scheduleSettle(zone.childNodes.length > 0 ? 250 : 100);
                };
                node.addEventListener('load', onStage2Complete, { once: true });
                node.addEventListener('error', finishTurn, { once: true });
              }
            });
          }
        });
        headObserver.observe(document.head, { childList: true });

        safetyTimer = window.setTimeout(finishTurn, 4000);

        const injectScript = () => {
          if (unmounted || turnClosed || !container.isConnected) {
            finishTurn();
            return;
          }
          const stage1Script = document.createElement('script');
          stage1Script.async = true;
          stage1Script.referrerPolicy = 'origin';
          stage1Script.src = `https://bengalads.com/widget-render.php?placement=${placement}&target=${encodedTarget}&width=${width}&height=${height}&v=20260816_2231`;
          stage1Script.addEventListener(
            'load',
            () => {
              // Once Stage 1 runs and stores visitor ID, release concurrent slots immediately
              if (hasVisitorId()) {
                pumpQueue(placement);
              }
            },
            { once: true }
          );
          stage1Script.addEventListener('error', finishTurn, { once: true });
          injectedScripts.push(stage1Script);
          document.head.appendChild(stage1Script);
        };

        if (delayMs > 0) {
          delayTimer = window.setTimeout(injectScript, delayMs);
        } else {
          injectScript();
        }

        return cancelActiveTurn;
      },
    };

    const q = getQueue(placement);

    const enqueueSlot = () => {
      if (unmounted || enqueued) return;
      enqueued = true;
      if (priorityPrimary) {
        q.high.push(entry);
      } else {
        q.normal.push(entry);
      }
      pumpQueue(placement);
    };

    let io: IntersectionObserver | null = null;
    const checkViewportAndEnqueue = () => {
      const rect = wrapper.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      return rect.top <= vh + 350 && rect.bottom >= -350;
    };

    if (
      priorityPrimary ||
      typeof IntersectionObserver === 'undefined' ||
      checkViewportAndEnqueue()
    ) {
      enqueueSlot();
    } else {
      // Load slots smoothly as the user approaches within 350px of the viewport
      io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            io?.disconnect();
            io = null;
            enqueueSlot();
          }
        },
        { rootMargin: '350px 0px' }
      );
      io.observe(wrapper);
    }

    return () => {
      unmounted = true;
      if (io) {
        io.disconnect();
        io = null;
      }
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (stopPollTimer !== null) window.clearTimeout(stopPollTimer);
      zoneObserver.disconnect();
      zone.removeEventListener('load', syncVisibility, true);

      const highIdx = q.high.indexOf(entry);
      if (highIdx !== -1) q.high.splice(highIdx, 1);
      const normalIdx = q.normal.indexOf(entry);
      if (normalIdx !== -1) q.normal.splice(normalIdx, 1);

      if (cancelActiveTurn) {
        cancelActiveTurn();
      }
      injectedScripts.forEach((s) => {
        if (s.parentNode) s.parentNode.removeChild(s);
      });

      container.replaceChildren();
      statusCbRef.current?.(false);
    };
  }, [placement, width, height, priorityPrimary, delayMs]);

  if (HIDE_ALL_ADS) return null;

  const defaultMargin = className.includes('my-') ? '' : hasAd ? 'my-2.5' : 'my-0';

  return (
    <div
      ref={wrapperRef}
      className={`flex flex-col items-center justify-center w-full min-h-[1px] ${
        hasAd ? defaultMargin : 'my-0'
      } ${hasAd ? className : ''}`}
    >
      {label && hasAd && (
        <span className="text-[10px] tracking-wider uppercase font-semibold text-neutral-500 mb-1 select-none">
          {label}
        </span>
      )}
      <div ref={containerRef} className="w-full flex items-center justify-center" />
    </div>
  );
};
