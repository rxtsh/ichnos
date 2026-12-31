import { useEffect, useState } from 'react';

export type Route =
  | { readonly name: 'home' }
  | { readonly name: 'how-to-play' }
  | { readonly name: 'dev-states' }
  | { readonly name: 'room'; readonly code: string }
  | { readonly name: 'replay'; readonly code: string };

export function parseRoute(pathname: string): Route {
  if (pathname === '/how-to-play') return { name: 'how-to-play' };
  if (pathname === '/dev/states') return { name: 'dev-states' };
  const replayMatch = /^\/r\/(\d{5})\/replay\/?$/.exec(pathname);
  if (replayMatch?.[1] !== undefined) {
    return { name: 'replay', code: replayMatch[1] };
  }
  const roomMatch = /^\/r\/(\d{5})\/?$/.exec(pathname);
  if (roomMatch?.[1] !== undefined) {
    return { name: 'room', code: roomMatch[1] };
  }
  return { name: 'home' };
}

export function navigate(path: string): void {
  if (window.location.pathname === path) return;
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.pathname));
  useEffect(() => {
    const onPop = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
    };
  }, []);
  return route;
}
